(() => {
  "use strict";

  const config = window.NOW_LITORAL_CONFIG || {};
  const $ = (selector, root = document) => root.querySelector(selector);

  function safeUrl(value) {
    try {
      const url = new URL(value, location.href);
      return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
    } catch (_) { return ""; }
  }

  function node(tag, className, value) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (value !== undefined) element.textContent = String(value);
    return element;
  }

  function addStyles() {
    const style = node("style");
    style.textContent = ".nl-noticias-propias{margin:1rem 0 1.5rem}.nl-noticias-propias>h2{margin-bottom:.85rem}.nl-noticia-propia .media{overflow:hidden}.nl-noticia-propia .media img{display:block;width:100%;height:100%;object-fit:cover}.nl-noticia-propia details{margin-top:.65rem}.nl-noticia-propia details summary{cursor:pointer;font-weight:700}.nl-noticia-propia details p{white-space:pre-line}.nl-noticia-propia .nl-fuente{display:inline-block;margin-top:.6rem;font-weight:700}.nl-ad-content{display:block;color:inherit;text-decoration:none}.nl-ad-image{display:block;width:100%;max-height:280px;object-fit:contain;border-radius:10px;margin:0 auto .6rem}.nl-ad-title{display:block;font-weight:800}.nl-ad-description{margin:.35rem 0 0}.nl-loterias{margin:1rem 0;padding:1rem;border:1px solid rgba(255,255,255,.13);border-radius:16px;background:linear-gradient(145deg,#102b49,#07182c);color:#f7fbff;box-shadow:0 12px 28px rgba(0,0,0,.16)}.nl-loterias small{display:block;color:#8fd5ff;font-size:.7rem;font-weight:800;letter-spacing:.12em;text-transform:uppercase}.nl-loterias h2{font-size:1.08rem;line-height:1.25;margin:.35rem 0}.nl-loterias p{font-size:.88rem;color:#c3d4e6;margin:.3rem 0 .8rem}.nl-loterias__links{display:grid;gap:.55rem}.nl-loteria-link{display:flex;align-items:center;justify-content:space-between;gap:.5rem;padding:.7rem .75rem;border:1px solid rgba(255,255,255,.15);border-radius:10px;background:rgba(255,255,255,.06);color:#fff;text-decoration:none;font-weight:750}.nl-loteria-link:hover{background:rgba(255,255,255,.12)}.nl-loterias__fuente{margin-top:.75rem!important;font-size:.72rem!important}.nl-admin-link{font-weight:700}";
    document.head.append(style);
  }

  function addAdminLink() {
    const footer = $(".pie__fila");
    if (!footer || $(".nl-admin-link", footer)) return;
    const line = node("p", "nl-admin-access");
    const link = node("a", "nl-admin-link", "Administración");
    link.href = "admin.html";
    line.append(link);
    footer.append(line);
  }

  function addLotteryWidget() {
    if ($("#nl-loterias")) return;
    const panel = node("section", "nl-loterias");
    panel.id = "nl-loterias";
    panel.append(node("small", "", "Resultados de hoy"));
    panel.append(node("h2", "", "Quinielas"));
    panel.append(node("p", "", "Consultá los sorteos de Entre Ríos y Nacional/Provincia."));
    const links = node("div", "nl-loterias__links");
    const options = [
      ["Tómbola de Entre Ríos", "https://www.loteriasmundiales.com.ar/Quinielas/entre-rios"],
      ["Nacional / Provincia", "https://www.loteriasmundiales.com.ar/Quinielas/nacional-provincia"]
    ];
    options.forEach(([label, href]) => {
      const link = node("a", "nl-loteria-link", label);
      link.href = href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.append(node("span", "", "Ver resultados ↗"));
      links.append(link);
    });
    panel.append(links);
    const source = node("p", "nl-loterias__fuente");
    source.append(document.createTextNode("Fuente: "));
    const sourceLink = node("a", "", "Loterías Mundiales");
    sourceLink.href = "https://www.loteriasmundiales.com.ar/";
    sourceLink.target = "_blank";
    sourceLink.rel = "noopener noreferrer";
    source.append(sourceLink);
    panel.append(source);
    const aside = $(".lateral");
    if (aside) aside.append(panel);
    else if ($("#secciones")) $("#secciones").after(panel);
  }

  function renderNews(rows) {
    let section = $("#nl-noticias-propias");
    if (!rows.length) {
      if (section) section.remove();
      return;
    }
    if (!section) {
      section = node("section", "nl-noticias-propias");
      section.id = "nl-noticias-propias";
      const filters = $("#filtros");
      if (filters) filters.before(section);
      else $("#destacadas")?.after(section);
    }
    section.replaceChildren(node("h2", "titulo-seccion", "Noticias de NOW LITORAL"));
    const grid = node("div", "grilla");
    rows.forEach((row) => {
      const article = node("article", "tarjeta nl-noticia-propia");
      const imageUrl = safeUrl(row.image_url);
      if (imageUrl) {
        const media = node("div", "media");
        const image = node("img");
        image.src = imageUrl;
        image.alt = row.title ? "Imagen: " + row.title : "Imagen de la noticia";
        image.loading = "lazy";
        image.decoding = "async";
        media.append(image);
        article.append(media);
      }
      const body = node("div", "tarjeta__cuerpo");
      const meta = node("div", "meta");
      meta.append(node("span", "chip", row.source_name || "NOW LITORAL"));
      meta.append(node("span", "cat", row.category || "Noticias"));
      body.append(meta, node("h3", "", row.title || "Noticia"));
      if (row.summary) body.append(node("p", "", row.summary));
      const stamp = row.published_at || row.created_at;
      if (stamp && !Number.isNaN(Date.parse(stamp))) {
        const time = node("time", "", new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(stamp)));
        time.dateTime = new Date(stamp).toISOString();
        body.append(time);
      }
      if (row.content) {
        const details = node("details", "");
        details.append(node("summary", "", "Leer noticia completa"), node("p", "", row.content));
        body.append(details);
      }
      const sourceUrl = safeUrl(row.source_url);
      if (sourceUrl) {
        const link = node("a", "nl-fuente", "Ver fuente original ↗");
        link.href = sourceUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        body.append(link);
      }
      article.append(body);
      grid.append(article);
    });
    section.append(grid);
  }

  function renderAds(rows) {
    const now = Date.now();
    const active = rows.filter((ad) => ad.is_active &&
      (!ad.starts_at || Date.parse(ad.starts_at) <= now) &&
      (!ad.ends_at || Date.parse(ad.ends_at) >= now));
    const slots = [
      ["top", '.publi[data-espacio="banner-superior"]'],
      ["sidebar", '.publi[data-espacio="lateral"]'],
      ["footer", '.publi[data-espacio="inferior"]']
    ];
    slots.forEach(([placement, selector]) => {
      const ad = active.find((item) => item.placement === placement);
      const slot = $(selector);
      if (!slot || !ad) return;
      const box = $(".publi__caja", slot);
      if (!box) return;
      box.replaceChildren();
      slot.hidden = false;
      const target = safeUrl(ad.target_url);
      const content = target ? node("a", "nl-ad-content") : node("div", "nl-ad-content");
      if (target) {
        content.href = target;
        content.target = "_blank";
        content.rel = "sponsored noopener noreferrer";
      }
      const imageUrl = safeUrl(ad.image_url);
      if (imageUrl) {
        const image = node("img", "nl-ad-image");
        image.src = imageUrl;
        image.alt = "Publicidad: " + (ad.title || "NOW LITORAL");
        image.loading = "lazy";
        content.append(image);
      }
      content.append(node("strong", "nl-ad-title", ad.title || "Publicidad"));
      if (ad.description) content.append(node("p", "nl-ad-description", ad.description));
      box.append(content);
    });
  }

  async function init() {
    addStyles();
    addAdminLink();
    addLotteryWidget();
    if (!window.supabase || !config.supabaseUrl || !config.supabaseAnonKey) return;
    try {
      const db = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
      const [newsResult, adsResult] = await Promise.all([
        db.from("site_news").select("id,title,summary,content,category,image_url,source_name,source_url,published_at,created_at").eq("status", "published").order("published_at", { ascending: false }).limit(12),
        db.from("advertisements").select("id,title,description,image_url,target_url,placement,is_active,starts_at,ends_at").eq("is_active", true).order("created_at", { ascending: false }).limit(50)
      ]);
      if (newsResult.error) console.warn("NOW LITORAL: no se pudieron leer las noticias del panel.", newsResult.error);
      else renderNews(newsResult.data || []);
      const ads = adsResult.data || [];
      if (adsResult.error) console.warn("NOW LITORAL: no se pudieron leer los avisos.", adsResult.error);
      else {
        renderAds(ads);
        const list = $("#lista");
        if (list) new MutationObserver(() => renderAds(ads)).observe(list, { childList: true });
      }
    } catch (error) {
      console.warn("NOW LITORAL: el contenido de Supabase no está disponible.", error);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
