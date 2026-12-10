(function () {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const config = window.NOW_LITORAL_CONFIG || {};
  const setupMessage = $("#setup-message");
  const statusMessage = $("#status-message");
  const loginPanel = $("#login-panel");
  const adminPanel = $("#admin-panel");
  const newsForm = $("#news-form");
  const adForm = $("#ad-form");
  let db = null;
  let newsRows = [];
  let adRows = [];

  function message(text, isError) {
    statusMessage.textContent = text;
    statusMessage.classList.toggle("error", Boolean(isError));
    statusMessage.hidden = false;
  }

  function clearMessage() {
    statusMessage.hidden = true;
    statusMessage.textContent = "";
  }

  function ensureConfigured() {
    if (!window.supabase || !config.supabaseUrl || !config.supabaseAnonKey) {
      setupMessage.textContent =
        "Falta completar web/config.js con la URL y la Publishable key de Supabase. Usá la clave pública del proyecto; nunca copies service_role aquí.";
      setupMessage.hidden = false;
      $("#login-form button").disabled = true;
      return false;
    }
    db = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
    return true;
  }

  function showLogin() {
    loginPanel.hidden = false;
    adminPanel.hidden = true;
  }

  async function showAdmin() {
    loginPanel.hidden = true;
    adminPanel.hidden = false;
    await Promise.all([loadNews(), loadAds()]);
  }

  async function verifyAdministrator() {
    const { data, error } = await db.rpc("is_admin");
    if (error || data !== true) {
      await db.auth.signOut();
      showLogin();
      throw new Error("Esta cuenta todavía no está habilitada para administrar NOW LITORAL.");
    }
  }

  async function connectSession() {
    const { data, error } = await db.auth.getSession();
    if (error) throw error;
    if (!data.session) {
      showLogin();
      return;
    }
    await verifyAdministrator();
    await showAdmin();
  }

  function safeImage(url) {
    try {
      const parsed = new URL(url);
      return ["https:", "http:"].includes(parsed.protocol) ? parsed.href : "";
    } catch (_) {
      return "";
    }
  }

  function inputDate(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  }

  function isoDate(value) {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }

  async function uploadImage(file, folder) {
    if (!file || !file.name) return "";
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (!allowed.includes(file.type)) throw new Error("El flyer debe ser JPG, PNG, WEBP o GIF.");
    if (file.size > 5 * 1024 * 1024) throw new Error("La imagen supera el máximo de 5 MB.");
    const suffix = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
    const path = folder + "/" + Date.now() + "-" + Math.random().toString(36).slice(2) + "." + suffix;
    const { error } = await db.storage.from("now-litoral-media").upload(path, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type
    });
    if (error) throw error;
    return db.storage.from("now-litoral-media").getPublicUrl(path).data.publicUrl;
  }

  function renderRows(container, rows, kind) {
    container.replaceChildren();
    if (!rows.length) {
      const empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = kind === "news" ? "Todavía no hay noticias cargadas." : "Todavía no hay avisos cargados.";
      container.append(empty);
      return;
    }
    rows.forEach((row) => {
      const item = document.createElement("article");
      item.className = "item";
      const image = document.createElement("img");
      image.alt = "";
      image.src = safeImage(row.image_url) || "assets/logo.svg";
      const body = document.createElement("div");
      const title = document.createElement("h3");
      title.textContent = row.title || "Sin título";
      const detail = document.createElement("p");
      if (kind === "news") {
        detail.textContent = (row.category || "Noticias") + " · " + (row.status === "published" ? "Publicada" : row.status === "archived" ? "Archivada" : "Borrador");
      } else {
        detail.textContent = (row.placement || "sidebar") + " · " + (row.is_active ? "Visible" : "Pausada");
      }
      body.append(title, detail);
      const actions = document.createElement("div");
      actions.className = "item-actions";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.dataset.action = "edit";
      edit.dataset.id = row.id;
      edit.textContent = "Editar";
      const state = document.createElement("button");
      state.type = "button";
      state.dataset.action = kind === "news" ? "archive" : row.is_active ? "pause" : "activate";
      state.dataset.id = row.id;
      state.className = kind === "news" ? "archive" : "pause";
      state.textContent = kind === "news" ? "Archivar" : row.is_active ? "Pausar" : "Activar";
      actions.append(edit, state);
      item.append(image, body, actions);
      container.append(item);
    });
  }

  async function loadNews() {
    const { data, error } = await db.from("site_news").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    newsRows = data || [];
    renderRows($("#news-list"), newsRows, "news");
  }

  async function loadAds() {
    const { data, error } = await db.from("advertisements").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    adRows = data || [];
    renderRows($("#ads-list"), adRows, "ads");
  }

  function cleanOptionalUrl(value, label) {
    const trimmed = String(value || "").trim();
    if (!trimmed) return null;
    try {
      const url = new URL(trimmed);
      if (!["http:", "https:"].includes(url.protocol)) throw new Error();
      return url.href;
    } catch (_) {
      throw new Error(label + " debe empezar con http:// o https://.");
    }
  }

  async function saveNews(event) {
    event.preventDefault();
    clearMessage();
    const form = new FormData(newsForm);
    const id = String(form.get("id") || "");
    const image = await uploadImage(form.get("image"), "news");
    const status = String(form.get("status"));
    const payload = {
      title: String(form.get("title") || "").trim(),
      summary: String(form.get("summary") || "").trim(),
      content: String(form.get("content") || "").trim(),
      category: String(form.get("category") || "General"),
      image_url: image || newsForm.dataset.imageUrl || null,
      source_name: "NOW LITORAL",
      source_url: cleanOptionalUrl(form.get("source_url"), "El enlace a la fuente"),
      status,
      published_at: status === "published" ? new Date().toISOString() : null,
      updated_at: new Date().toISOString()
    };
    const result = id
      ? await db.from("site_news").update(payload).eq("id", id)
      : await db.from("site_news").insert(payload);
    if (result.error) throw result.error;
    newsForm.reset();
    newsForm.dataset.imageUrl = "";
    $("#news-form-title").textContent = "Cargar noticia";
    message("Noticia guardada. Si está publicada, ya aparece en la portada.", false);
    await loadNews();
  }

  async function saveAd(event) {
    event.preventDefault();
    clearMessage();
    const form = new FormData(adForm);
    const id = String(form.get("id") || "");
    const image = await uploadImage(form.get("image"), "ads");
    const imageUrl = image || adForm.dataset.imageUrl || "";
    if (!imageUrl) throw new Error("Elegí el flyer o la imagen del aviso.");
    const starts = isoDate(form.get("starts_at"));
    const ends = isoDate(form.get("ends_at"));
    if (starts && ends && new Date(ends) < new Date(starts)) throw new Error("La fecha de fin debe ser posterior a la fecha de inicio.");
    const payload = {
      title: String(form.get("title") || "").trim(),
      description: String(form.get("description") || "").trim(),
      image_url: imageUrl,
      target_url: cleanOptionalUrl(form.get("target_url"), "El enlace de la publicidad"),
      placement: String(form.get("placement") || "sidebar"),
      is_active: String(form.get("is_active")) === "true",
      starts_at: starts,
      ends_at: ends,
      updated_at: new Date().toISOString()
    };
    const result = id
      ? await db.from("advertisements").update(payload).eq("id", id)
      : await db.from("advertisements").insert(payload);
    if (result.error) throw result.error;
    adForm.reset();
    adForm.dataset.imageUrl = "";
    $("#ad-form-title").textContent = "Subir publicidad";
    message("Publicidad guardada. Los visitantes la verán según su ubicación y vigencia.", false);
    await loadAds();
  }

  function fillNews(id) {
    const row = newsRows.find((item) => item.id === id);
    if (!row) return;
    newsForm.elements.id.value = row.id;
    newsForm.elements.title.value = row.title || "";
    newsForm.elements.category.value = row.category || "Locales";
    newsForm.elements.status.value = row.status || "draft";
    newsForm.elements.summary.value = row.summary || "";
    newsForm.elements.content.value = row.content || "";
    newsForm.elements.source_url.value = row.source_url || "";
    newsForm.dataset.imageUrl = row.image_url || "";
    $("#news-form-title").textContent = "Editar noticia";
    newsForm.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function fillAd(id) {
    const row = adRows.find((item) => item.id === id);
    if (!row) return;
    adForm.elements.id.value = row.id;
    adForm.elements.title.value = row.title || "";
    adForm.elements.description.value = row.description || "";
    adForm.elements.target_url.value = row.target_url || "";
    adForm.elements.placement.value = row.placement || "sidebar";
    adForm.elements.is_active.value = String(Boolean(row.is_active));
    adForm.elements.starts_at.value = inputDate(row.starts_at);
    adForm.elements.ends_at.value = inputDate(row.ends_at);
    adForm.dataset.imageUrl = row.image_url || "";
    $("#ad-form-title").textContent = "Editar publicidad";
    adForm.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function handleListAction(event, kind) {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const id = button.dataset.id;
    if (button.dataset.action === "edit") {
      if (kind === "news") fillNews(id);
      else fillAd(id);
      return;
    }
    clearMessage();
    const table = kind === "news" ? "site_news" : "advertisements";
    const values = kind === "news"
      ? { status: "archived", updated_at: new Date().toISOString() }
      : { is_active: button.dataset.action === "activate", updated_at: new Date().toISOString() };
    const { error } = await db.from(table).update(values).eq("id", id);
    if (error) throw error;
    message(kind === "news" ? "Noticia archivada." : values.is_active ? "Publicidad activada." : "Publicidad pausada.", false);
    if (kind === "news") await loadNews();
    else await loadAds();
  }

  function runSafely(task) {
    return async function (event) {
      try {
        await task(event);
      } catch (error) {
        message(error && error.message ? error.message : "No se pudo guardar. Revisá la conexión e intentá otra vez.", true);
      }
    };
  }

  $("#login-form").addEventListener("submit", runSafely(async (event) => {
    event.preventDefault();
    clearMessage();
    const form = new FormData(event.currentTarget);
    const { error } = await db.auth.signInWithPassword({
      email: String(form.get("email") || "").trim(),
      password: String(form.get("password") || "")
    });
    if (error) throw new Error("No se pudo iniciar sesión. Revisá el correo y la contraseña.");
    await verifyAdministrator();
    await showAdmin();
  }));

  $("#signout").addEventListener("click", runSafely(async () => {
    await db.auth.signOut();
    showLogin();
    message("Sesión cerrada.", false);
  }));

  newsForm.addEventListener("submit", runSafely(saveNews));
  adForm.addEventListener("submit", runSafely(saveAd));
  $("#news-reset").addEventListener("click", () => { newsForm.reset(); newsForm.dataset.imageUrl = ""; $("#news-form-title").textContent = "Cargar noticia"; });
  $("#ad-reset").addEventListener("click", () => { adForm.reset(); adForm.dataset.imageUrl = ""; $("#ad-form-title").textContent = "Subir publicidad"; });
  $("#refresh-news").addEventListener("click", runSafely(loadNews));
  $("#refresh-ads").addEventListener("click", runSafely(loadAds));
  $("#news-list").addEventListener("click", runSafely((event) => handleListAction(event, "news")));
  $("#ads-list").addEventListener("click", runSafely((event) => handleListAction(event, "ads")));
  document.querySelectorAll(".tab").forEach((button) => button.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((tab) => tab.classList.toggle("active", tab === button));
    document.querySelectorAll(".view").forEach((view) => { view.hidden = view.id !== button.dataset.view; });
  }));

  if (!ensureConfigured()) return;
  connectSession().catch((error) => {
    showLogin();
    message(error && error.message ? error.message : "No se pudo conectar con Supabase.", true);
  });
})();
