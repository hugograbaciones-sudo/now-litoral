(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const state = { news: [], manual: [], ads: [], category: "Todas", query: "", sort: "newest", limit: 12 };
  let db = null;

  function cleanUrl(value) {
    try {
      const url = new URL(value, location.href);
      return ["http:", "https:"].includes(url.protocol) ? url.href : "";
    } catch (_) {
      return "";
    }
  }

  function validImage(value) {
    const url = cleanUrl(value);
    return url && /^https?:/.test(url) ? url : "";
  }

  function dateLabel(value) {
    if (!value) return "Fecha no informada";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? "Fecha no informada"
      : new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(date);
  }

  function relative(value) {
    if (!value) return "Reciente";
    const date = new Date(value);
    const hours = Math.max(0, Math.floor((Date.now() - date.getTime()) / 3600000));
    return Number.isNaN(date.getTime()) ? "Reciente" : hours < 1 ? "Hace minutos" : hours < 24 ? "Hace " + hours + " h" : dateLabel(value);
  }

  function allItems() {
    return state.news.concat(state.manual);
  }

  function storyCard(item) {
    const article = document.createElement("article");
    article.className = "story";
    const imageUrl = validImage(item.image_url);
    if (imageUrl) {
      const image = document.createElement("img");
      image.className = "story-image";
      image.src = imageUrl;
      image.alt = "";
      image.loading = "lazy";
      article.append(image);
    }
    const meta = document.createElement("div");
    meta.className = "meta";
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = (item.categorias || [item.category || "Noticias"])[0];
    const time = document.createElement("time");
    time.className = "time";
    time.textContent = relative(item.publicado_en);
    meta.append(tag, time);
    const title = document.createElement("h3");
    title.textContent = item.titulo || "Noticia";
    const summary = document.createElement("p");
    summary.textContent = item.resumen || "Consultá la nota completa en la fuente original.";
    const foot = document.createElement("div");
    foot.className = "story-foot";
    const source = document.createElement("b");
    source.textContent = item.medio || "NOW LITORAL";
    const link = document.createElement("a");
    const url = cleanUrl(item.enlace);
    link.href = url || "#";
    link.textContent = url ? "Leer en " + (item.medio || "la fuente") + " ↗" : "Publicación propia";
    if (url) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
    foot.append(source, link);
    article.append(meta, title, summary, foot);
    return article;
  }

  function renderStories() {
    const query = state.query.toLowerCase();
    const category = state.category.toLowerCase();
    const items = allItems().filter((item) => {
      const categories = (item.categorias || [item.category || ""]).join(" ").toLowerCase();
      const text = [item.titulo, item.medio, item.resumen].join(" ").toLowerCase();
      return (category === "todas" || categories.includes(category)) && (!query || text.includes(query));
    });
    items.sort(state.sort === "source"
      ? (a, b) => String(a.medio || "").localeCompare(String(b.medio || ""), "es")
      : (a, b) => new Date(b.publicado_en || 0) - new Date(a.publicado_en || 0));
    $("count").textContent = (state.category === "Todas" ? "Todas las secciones" : state.category) + " · " + items.length + " noticias";
    const stories = $("stories");
    stories.replaceChildren(...items.slice(0, state.limit).map(storyCard));
    $("empty").hidden = items.length > 0;
    $("more").hidden = items.length <= state.limit;
  }

  function makeAdLink(url) {
    const link = document.createElement("a");
    const safeUrl = cleanUrl(url);
    link.href = safeUrl || "#publicidad";
    if (safeUrl) {
      link.target = "_blank";
      link.rel = "noopener noreferrer sponsored";
    }
    return link;
  }

  function renderTopAd(ad) {
    const box = document.querySelector(".ad-banner");
    if (!box || !ad) return;
    box.replaceChildren();
    const label = document.createElement("label");
    label.textContent = "PUBLICIDAD";
    const content = document.createElement("div");
    content.className = "ad-copy";
    const title = document.createElement("b");
    title.textContent = ad.title;
    const description = document.createElement("p");
    description.textContent = ad.description || "Conocé esta propuesta local.";
    content.append(title, description);
    const imageUrl = validImage(ad.image_url);
    if (imageUrl) {
      const image = document.createElement("img");
      image.className = "ad-flyer";
      image.src = imageUrl;
      image.alt = "Publicidad: " + ad.title;
      image.loading = "lazy";
      if (cleanUrl(ad.target_url)) {
        const link = makeAdLink(ad.target_url);
        link.className = "ad-image-link";
        link.append(image);
        box.append(label, link, content);
      } else {
        box.append(label, image, content);
      }
    } else {
      box.append(label, content);
    }
    if (cleanUrl(ad.target_url)) {
      const link = makeAdLink(ad.target_url);
      link.className = "ad-cta";
      link.textContent = "Ver promoción ↗";
      box.append(link);
    }
  }

  function renderSideAd(ad) {
    const card = document.querySelector(".ad-card");
    if (!card || !ad) return;
    card.replaceChildren();
    const label = document.createElement("small");
    label.textContent = "PUBLICIDAD";
    const imageUrl = validImage(ad.image_url);
    if (imageUrl) {
      const image = document.createElement("img");
      image.className = "ad-card-image";
      image.src = imageUrl;
      image.alt = "Publicidad: " + ad.title;
      image.loading = "lazy";
      if (cleanUrl(ad.target_url)) {
        const link = makeAdLink(ad.target_url);
        link.append(image);
        card.append(label, link);
      } else {
        card.append(label, image);
      }
    } else {
      card.append(label);
    }
    const title = document.createElement("h3");
    title.textContent = ad.title;
    const description = document.createElement("p");
    description.textContent = ad.description || "Publicidad local en NOW LITORAL.";
    card.append(title, description);
    if (cleanUrl(ad.target_url)) {
      const link = makeAdLink(ad.target_url);
      link.className = "ad-target";
      link.textContent = "Conocer la propuesta →";
      card.append(link);
    }
  }

  function renderFooterAd(ad) {
    const footer = document.querySelector("footer");
    if (!footer || !ad) return;
    let card = document.getElementById("footer-ad");
    if (!card) {
      card = document.createElement("section");
      card.id = "footer-ad";
      card.className = "footer-ad";
      footer.before(card);
    }
    card.replaceChildren();
    const label = document.createElement("small");
    label.textContent = "PUBLICIDAD";
    const imageUrl = validImage(ad.image_url);
    if (imageUrl) {
      const image = document.createElement("img");
      image.src = imageUrl;
      image.alt = "Publicidad: " + ad.title;
      image.loading = "lazy";
      card.append(label, image);
    } else {
      card.append(label);
    }
    const title = document.createElement("b");
    title.textContent = ad.title;
    const text = document.createElement("p");
    text.textContent = ad.description || "";
    card.append(title, text);
    if (cleanUrl(ad.target_url)) {
      const link = makeAdLink(ad.target_url);
      link.textContent = "Ver promoción ↗";
      card.append(link);
    }
  }

  function showRadioLink() {
    const radio = document.querySelector(".radio");
    if (!radio) return;
    const note = $("radio-note");
    if (note) note.textContent = "Escuchá la transmisión en el reproductor de Supermercado Malambo.";
    const audio = $("player");
    if (audio) audio.remove();
    const details = radio.querySelector("details");
    if (details) details.remove();
    let link = radio.querySelector(".radio-live-link");
    if (!link) {
      link = document.createElement("a");
      link.className = "btn btn-primary radio-live-link";
      link.href = "https://supermarketmalambo.connectionstreaming.com/";
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Escuchar en vivo ↗";
      radio.append(link);
    }
  }

  function removePublicPostingControls() {
    const openPost = $("open-post");
    if (openPost) openPost.remove();
    const manual = document.querySelector(".manual");
    if (manual) manual.remove();
    const dialog = $("post-dialog");
    if (dialog) dialog.remove();
    const exportButton = $("export");
    if (exportButton) exportButton.remove();
    const footer = document.querySelector("footer");
    if (footer && !footer.querySelector(".admin-link")) {
      const link = document.createElement("a");
      link.className = "admin-link";
      link.href = "admin.html";
      link.textContent = "Administración";
      footer.append(link);
    }
  }

  function renderAds() {
    const now = Date.now();
    const active = state.ads.filter((ad) => ad.is_active &&
      (!ad.starts_at || new Date(ad.starts_at).getTime() <= now) &&
      (!ad.ends_at || new Date(ad.ends_at).getTime() >= now));
    renderTopAd(active.find((ad) => ad.placement === "top"));
    renderSideAd(active.find((ad) => ad.placement === "sidebar"));
    renderFooterAd(active.find((ad) => ad.placement === "footer"));
  }

  async function loadScript(url) {
    if ([...document.scripts].some((script) => script.src === url && script.dataset.ready === "true")) return;
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = url;
      script.async = true;
      script.onload = () => { script.dataset.ready = "true"; resolve(); };
      script.onerror = () => reject(new Error("No se pudo cargar un componente del sitio."));
      document.head.append(script);
    });
  }

  async function connectSupabase() {
    await loadScript(new URL("config.js", location.href).href);
    const config = window.NOW_LITORAL_CONFIG || {};
    if (!config.supabaseUrl || !config.supabaseAnonKey) return;
    await loadScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2");
    if (!window.supabase) return;
    db = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
    const [newsResult, adsResult] = await Promise.all([
      db.from("site_news").select("id,title,summary,category,image_url,source_name,source_url,status,published_at,created_at")
        .eq("status", "published").order("published_at", { ascending: false }),
      db.from("advertisements").select("id,title,description,image_url,target_url,placement,is_active,starts_at,ends_at")
        .eq("is_active", true).order("created_at", { ascending: false })
    ]);
    if (!newsResult.error) {
      state.manual = (newsResult.data || []).map((row) => ({
        id: row.id,
        titulo: row.title,
        medio: row.source_name || "NOW LITORAL",
        publicado_en: row.published_at || row.created_at,
        categorias: [row.category || "Locales"],
        resumen: row.summary || row.content || "",
        enlace: row.source_url || "",
        image_url: row.image_url || ""
      }));
    }
    if (!adsResult.error) state.ads = adsResult.data || [];
    renderStories();
    renderAds();
    const errors = [newsResult.error, adsResult.error].filter(Boolean);
    if (errors.length) console.warn("NOW LITORAL: no se pudieron cargar todos los contenidos remotos.", errors);
  }

  async function init() {
    const style = document.createElement("link");
    style.rel = "stylesheet";
    style.href = new URL("dynamic.css", location.href).href;
    document.head.append(style);
    const now = new Date();
    $("today").textContent = new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long" }).format(now);
    $("year").textContent = String(now.getFullYear());
    removePublicPostingControls();
    showRadioLink();
    let data = { noticias: [], fuentes: [] };
    let manual = { noticias: [] };
    try {
      const response = await fetch("data/noticias.json", { cache: "no-store" });
      if (response.ok) data = await response.json();
    } catch (_) {}
    try {
      const response = await fetch("data/manuales.json", { cache: "no-store" });
      if (response.ok) manual = await response.json();
    } catch (_) {}
    state.news = (Array.isArray(data) ? data : (data.noticias || []))
      .concat(Array.isArray(manual) ? manual : (manual.noticias || []));
    const generated = data.generado_en;
    $("updated").textContent = generated ? "Actualizado " + dateLabel(generated) : "Esperando primera actualización";
    const activeSources = (data.fuentes || []).filter((source) => source.estado === "OK").length;
    $("sources").textContent = activeSources ? activeSources + " fuentes activas" : "Feeds listos para actualizar";
    renderStories();
    document.querySelectorAll("nav button").forEach((button) => button.addEventListener("click", () => {
      document.querySelectorAll("nav button").forEach((item) => item.classList.remove("selected"));
      button.classList.add("selected");
      state.category = button.dataset.cat;
      state.limit = 12;
      renderStories();
    }));
    $("search").addEventListener("input", (event) => {
      state.query = event.target.value;
      state.limit = 12;
      renderStories();
    });
    $("sort").addEventListener("change", (event) => {
      state.sort = event.target.value;
      renderStories();
    });
    $("more").addEventListener("click", () => {
      state.limit += 12;
      renderStories();
    });
    try {
      await connectSupabase();
    } catch (error) {
      console.warn("NOW LITORAL: se muestran las noticias RSS guardadas; no se pudo conectar el panel remoto.", error);
    }
  }

  init();
})();
