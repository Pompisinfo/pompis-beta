// Estadística de Pompis: de dónde llega cada visita y cuánto tarda en cargar.
// Anónimo: sin cookies ni datos personales. Solo origen (instagram, google…),
// la página de entrada y tiempos. Se guarda en la tabla «eventos» de Supabase.
(function () {
  if (window.pompisOrigen) return;
  // Robots (Google, herramientas de prueba…) no cuentan como visitas.
  var ua = navigator.userAgent || "";
  if (navigator.webdriver || /bot|crawl|spider|slurp|google-inspectiontool|lighthouse|headless|preview|facebookexternalhit|whatsapp|python|curl/i.test(ua)) return;
  var SUPA = "https://gaokdumpodqzllpskmjb.supabase.co/rest/v1/eventos";
  var CLAVE = "sb_publishable_RDSmDVuGBOcILwR0-agLTA_6nXx8XOF";
  var t0 = Date.now();

  function recortar(s, n) { s = (s || "").toString().trim(); return s ? s.slice(0, n) : null; }

  function sesionNueva() {
    var s = "";
    for (var i = 0; i < 16; i++) s += Math.floor(Math.random() * 16).toString(16);
    return s;
  }

  // Clasifica el origen: primero ?utm_source=…, si no, la web de la que viene.
  function clasificar(params, ref) {
    var utm = (params.get("utm_source") || params.get("src") || "").toLowerCase();
    if (utm) {
      utm = utm.replace(/[^a-z0-9_\-]/g, "").slice(0, 30) || "otro";
      // Instagram y Facebook añaden por su cuenta utm_source=ig / fb.
      var alias = { ig: "instagram", insta: "instagram", fb: "facebook", wa: "whatsapp", tt: "tiktok" };
      return alias[utm] || utm;
    }
    if (params.get("fbclid")) return "facebook";
    if (params.get("gclid")) return "google_anuncios";
    var h = "";
    try { h = ref ? new URL(ref).hostname.toLowerCase() : ""; } catch (e) { h = ""; }
    if (!h) return "directo";
    if (h.indexOf("pompis.es") >= 0) return "interno";
    if (h.indexOf("instagram") >= 0) return "instagram";
    if (h.indexOf("facebook") >= 0 || h === "l.facebook.com" || h === "lm.facebook.com") return "facebook";
    if (h.indexOf("google") >= 0) return "google";
    if (h.indexOf("bing") >= 0 || h.indexOf("duckduckgo") >= 0 || h.indexOf("yahoo") >= 0 || h.indexOf("ecosia") >= 0) return "otro_buscador";
    if (h.indexOf("whatsapp") >= 0 || h === "wa.me") return "whatsapp";
    if (h.indexOf("tiktok") >= 0) return "tiktok";
    if (h.indexOf("t.co") === 0 || h.indexOf("twitter") >= 0 || h.indexOf("x.com") >= 0) return "x";
    if (h.indexOf("chatgpt") >= 0 || h.indexOf("openai") >= 0 || h.indexOf("perplexity") >= 0 || h.indexOf("gemini") >= 0 || h.indexOf("claude") >= 0) return "ia";
    return "web:" + h.replace(/^www\./, "").slice(0, 40);
  }

  var params;
  try { params = new URLSearchParams(location.search); } catch (e) { params = { get: function () { return null; } }; }

  // Dentro de la misma pestaña se conserva el origen con el que llegó la persona
  // (si pasa de una página de tallas a la app, sigue contando como «google», por ejemplo).
  var guardado = null;
  try { guardado = JSON.parse(sessionStorage.getItem("pompisOrigen") || "null"); } catch (e) {}
  var origenAhora = clasificar(params, document.referrer);
  var nuevo = !guardado || (origenAhora !== "interno" && origenAhora !== "directo" && origenAhora !== guardado.origen);
  var datos = nuevo ? {
    sesion: sesionNueva(),
    origen: origenAhora === "interno" ? "directo" : origenAhora,
    campana: recortar(params.get("utm_campaign") || params.get("utm_content"), 60),
    referente: recortar(document.referrer ? document.referrer.split("?")[0] : "", 200),
    entrada: recortar(location.pathname, 120)
  } : guardado;
  try { sessionStorage.setItem("pompisOrigen", JSON.stringify(datos)); } catch (e) {}

  var movil = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ? "movil" : "escritorio";
  // La app vive en la portada; el resto son páginas de tallas, guías, etc.
  var esApp = location.pathname === "/" || location.pathname === "/index.html";
  var pagina = recortar(location.pathname, 40);

  function enviar(tipo, extra) {
    try {
      var fila = {
        tipo: tipo, sesion: datos.sesion, dispositivo: movil,
        origen: datos.origen, campana: datos.campana, referente: datos.referente,
        entrada: datos.entrada, pantalla: pagina
      };
      for (var k in extra) fila[k] = extra[k];
      fetch(SUPA, {
        method: "POST", keepalive: true,
        headers: { "apikey": CLAVE, "Content-Type": "application/json", "Prefer": "return=minimal" },
        body: JSON.stringify(fila)
      }).catch(function () {});
    } catch (e) {}
  }

  window.pompisOrigen = datos;
  // La app (Flutter) lee esto para usar la misma sesión y el mismo origen.
  window.pompisOrigenJson = function () { return JSON.stringify(datos); };

  // 1) Llegada: se apunta al momento, antes de que cargue la app.
  enviar(esApp ? "llegada" : "llegada_seo", {});

  if (!esApp) {
    // En las páginas de tallas y guías: apuntar los clics que salen hacia una tienda.
    document.addEventListener("click", function (ev) {
      var a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
      if (!a) return;
      var u;
      try { u = new URL(a.href, location.href); } catch (e) { return; }
      if (u.hostname.indexOf("pompis.es") >= 0 || u.protocol.indexOf("http") !== 0) return;
      enviar("clic_oferta", { enlace: recortar(a.href, 1000), tienda: recortar(u.hostname.replace(/^www\./, ""), 60) });
    }, true);
    return;
  }

  // 2) Carga: cuánto tarda la app en enseñar su primera pantalla.
  var cargada = false;
  window.addEventListener("flutter-first-frame", function () {
    if (cargada) return;
    cargada = true;
    enviar("cargada", { carga_ms: Date.now() - t0 });
  });
  // 3) Abandono: se fue antes de que terminara de cargar.
  function salir() {
    if (cargada || salir.hecho) return;
    salir.hecho = true;
    enviar("abandono_carga", { carga_ms: Date.now() - t0 });
  }
  window.addEventListener("pagehide", salir);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") salir();
  });
})();
