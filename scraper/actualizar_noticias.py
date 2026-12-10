#!/usr/bin/env python3
"""Actualiza el archivo estático de NOW LITORAL desde feeds verificados."""
import hashlib
import html
import json
import re
import sys
import time
import unicodedata
from difflib import SequenceMatcher
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

import feedparser
import requests

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
DATA = WEB / "data"
CONFIG = Path(__file__).with_name("fuentes.json")
HISTORY_HOURS = 48
MAX_SUMMARY = 280
UA = "NOWLitoral/1.0 (+https://nowlitoral.com; agregador con atribucion)"
SESSION = requests.Session()
SESSION.headers.update({"User-Agent": UA, "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml, */*;q=0.5"})


def utcnow():
    return datetime.now(timezone.utc)


def iso(dt):
    return dt.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z") if dt else None


def clean_url(value):
    if not value:
        return ""
    try:
        parts = urlsplit(value.strip())
        if parts.scheme not in ("http", "https") or not parts.netloc:
            return ""
        query = [(k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True)
                 if not k.lower().startswith("utm_") and k.lower() not in ("fbclid", "gclid", "mc_cid", "mc_eid")]
        return urlunsplit((parts.scheme.lower(), parts.netloc.lower(), parts.path.rstrip("/") or "/", urlencode(query), ""))
    except Exception:
        return ""


def plain_text(value):
    value = re.sub(r"(?is)<(script|style).*?>.*?</\1>", " ", value or "")
    value = re.sub(r"(?s)<[^>]+>", " ", value)
    value = html.unescape(value)
    return re.sub(r"\s+", " ", value).strip()


def entry_time(entry):
    for key in ("published_parsed", "updated_parsed", "created_parsed"):
        value = entry.get(key)
        if value:
            try:
                return datetime(*value[:6], tzinfo=timezone.utc)
            except (TypeError, ValueError):
                pass
    return None


def article_id(source_id, link, guid, title):
    identity = clean_url(link) or str(guid or "").strip() or (source_id + ":" + plain_text(title).lower())
    return hashlib.sha256(identity.encode("utf-8")).hexdigest()[:20]


def still_in_history(item, cutoff):
    stamp = item.get("publicado_en") or item.get("recopilado_en")
    if not stamp:
        return False
    try:
        parsed = datetime.fromisoformat(stamp.replace("Z", "+00:00"))
        return parsed >= cutoff
    except (ValueError, TypeError):
        return False


def fetch_source(source, now):
    response = SESSION.get(source["feed"], timeout=(8, 18))
    response.raise_for_status()
    parsed = feedparser.parse(response.content)
    if not parsed.entries:
        raise ValueError("La respuesta no contiene noticias RSS/Atom procesables")
    out = []
    for entry in parsed.entries:
        title = plain_text(entry.get("title", ""))
        link = clean_url(entry.get("link", ""))
        if not title or not link:
            continue
        published = entry_time(entry)
        summary = plain_text(entry.get("summary", "") or entry.get("description", ""))[:MAX_SUMMARY]
        out.append({
            "id": article_id(source["id"], link, entry.get("id"), title),
            "titulo": title,
            "medio": source["nombre"],
            "publicado_en": iso(published),
            "categorias": [source["categoria"]],
            "resumen": summary,
            "enlace": link,
            "recopilado_en": iso(now),
            "estado": "procesada"
        })
    if not out:
        raise ValueError("El feed no tiene entradas con título y enlace válidos")
    return out


def normalized_title(text):
    text = unicodedata.normalize("NFKD", plain_text(text).casefold())
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


def possible_duplicate(item, candidates):
    title = normalized_title(item.get("titulo", ""))
    if len(title) < 18:
        return None
    stamp = item.get("publicado_en") or item.get("recopilado_en")
    try:
        moment = datetime.fromisoformat(stamp.replace("Z", "+00:00"))
    except (AttributeError, ValueError):
        moment = None
    for other in candidates:
        if other.get("medio") == item.get("medio"):
            continue
        other_title = normalized_title(other.get("titulo", ""))
        if len(other_title) < 18:
            continue
        other_stamp = other.get("publicado_en") or other.get("recopilado_en")
        try:
            other_moment = datetime.fromisoformat(other_stamp.replace("Z", "+00:00"))
        except (AttributeError, ValueError):
            other_moment = None
        if moment and other_moment and abs((moment - other_moment).total_seconds()) > 8 * 3600:
            continue
        if title == other_title or SequenceMatcher(None, title, other_title).ratio() >= 0.90:
            return {"id": other.get("id"), "medio": other.get("medio")}
    return None


def main():
    DATA.mkdir(parents=True, exist_ok=True)
    config = json.loads(CONFIG.read_text(encoding="utf-8"))
    sources = config.get("fuentes", [])
    now = utcnow()
    cutoff = now - timedelta(hours=HISTORY_HOURS)
    output_path = DATA / "noticias.json"
    previous = json.loads(output_path.read_text(encoding="utf-8")) if output_path.exists() else {}
    known = {}
    for item in previous.get("noticias", []):
        if still_in_history(item, cutoff):
            key = clean_url(item.get("enlace", "")) or item.get("id")
            if key:
                known[key] = item

    statuses, failures = [], 0
    for source in sources:
        try:
            batch = fetch_source(source, now)
            added = 0
            for item in batch:
                key = clean_url(item["enlace"])
                if key not in known:
                    possible = possible_duplicate(item, known.values())
                    if possible:
                        item["posible_duplicada_de"] = possible["id"]
                        item["posible_duplicada_medio"] = possible["medio"]
                    known[key] = item
                    added += 1
            statuses.append({"id": source["id"], "nombre": source["nombre"], "estado": "OK", "recopiladas": len(batch), "nuevas": added, "comprobada_en": iso(now)})
            print("[OK] {}: {} notas ({} nuevas)".format(source["nombre"], len(batch), added))
        except Exception as exc:
            failures += 1
            statuses.append({"id": source["id"], "nombre": source["nombre"], "estado": "ERROR", "error": "{}: {}".format(type(exc).__name__, str(exc)[:240]), "comprobada_en": iso(now)})
            print("[ERROR] {}: {}".format(source["nombre"], exc))

    articles = [item for item in known.values() if still_in_history(item, cutoff)]
    articles.sort(key=lambda x: x.get("publicado_en") or x.get("recopilado_en") or "", reverse=True)
    payload = {"generado_en": iso(now), "historial_horas": HISTORY_HOURS, "fuentes": statuses, "noticias": articles}
    output_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (DATA / "informe_actualizacion.json").write_text(json.dumps({"generado_en": iso(now), "fuentes_ok": len(sources) - failures, "fuentes_con_error": failures, "noticias": len(articles), "resultados": statuses}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("Listo: {} noticias; {} fuentes con error.".format(len(articles), failures))
    return 1 if failures == len(sources) and sources else 0


if __name__ == "__main__":
    sys.exit(main())
