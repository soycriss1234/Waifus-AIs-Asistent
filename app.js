(function () {
  const DEFAULT_SPRITES = {
    neutral: "neutral.png", hablando: "hablando.png", parpadeo: "parpadeo.png",
    alegre: "alegre.png", feliz: "feliz.png", enamorada: "enamorada.png",
    verguenza: "verguenza.png", pensando: "pensando.png", sorpresa: "sorpresa.png",
    triste: "triste.png", enojada: "enojada.png"
  };

  const BG_THEMES = {
    azul:      { top: "#10284d", mid: "#0b1830", bot: "#070d17", accent: "#4da3ff", aura: "rgba(77, 163, 255, 0.36)", border: "rgba(116, 185, 255, 0.42)" },
    sakura:    { top: "#4a1939", mid: "#290e22", bot: "#11060e", accent: "#f472b6", aura: "rgba(244, 114, 182, 0.38)", border: "rgba(244, 114, 182, 0.42)" },
    morado:    { top: "#31195c", mid: "#1b0e36", bot: "#0b0617", accent: "#a78bfa", aura: "rgba(167, 139, 250, 0.38)", border: "rgba(167, 139, 250, 0.42)" },
    esmeralda: { top: "#0f4030", mid: "#09261d", bot: "#04110c", accent: "#34d399", aura: "rgba(52, 211, 153, 0.35)", border: "rgba(52, 211, 153, 0.42)" },
    atardecer: { top: "#4d2314", mid: "#2b130b", bot: "#120805", accent: "#fb923c", aura: "rgba(251, 146, 60, 0.36)", border: "rgba(251, 146, 60, 0.42)" },
    amoled:    { top: "#181b24", mid: "#0a0c10", bot: "#000000", accent: "#94a3b8", aura: "rgba(148, 163, 184, 0.22)", border: "rgba(148, 163, 184, 0.35)" }
  };

  const AURA_POR_EMOCION = {
    neutral: "rgba(77, 163, 255, 0.32)", hablando: "rgba(77, 163, 255, 0.36)",
    alegre: "rgba(56, 189, 248, 0.38)", feliz: "rgba(250, 204, 21, 0.28)",
    enamorada: "rgba(244, 114, 182, 0.38)", verguenza: "rgba(251, 113, 133, 0.34)",
    pensando: "rgba(129, 140, 248, 0.32)", sorpresa: "rgba(96, 165, 250, 0.42)",
    triste: "rgba(59, 130, 246, 0.22)", enojada: "rgba(239, 68, 68, 0.32)"
  };

  const PROVIDER_DEFAULTS = {
    gemini: { model: "gemini-3.5-lite", endpoint: "" },
    openai: { model: "gpt-4o-mini", endpoint: "https://api.openai.com/v1/chat/completions" },
    groq: { model: "llama-3.3-70b-versatile", endpoint: "https://api.groq.com/openai/v1/chat/completions" },
    openrouter: { model: "google/gemini-2.0-flash-001", endpoint: "https://openrouter.ai/api/v1/chat/completions" },
    deepseek: { model: "deepseek-chat", endpoint: "https://api.deepseek.com/chat/completions" },
    custom: { model: "local-model", endpoint: "http://localhost:11434/v1/chat/completions" }
  };

  const REGLA_EMOCIONES = "\n\nREGLA OBLIGATORIA: Empieza SIEMPRE tu respuesta con exactamente una emoción entre corchetes de esta lista: [neutral], [alegre], [feliz], [enamorada], [verguenza], [pensando], [sorpresa], [triste], [enojada]. Responde de forma natural, breve y sin usar asteriscos ni markdown.";

  const CFG_KEY = "ai_studio_ia_cfg_v1";
  const IA_KEY_STORAGE = "ai_studio_ia_apikey_v1";
  const FISH_KEY_STORAGE = "ai_studio_fish_apikey_v1";
  const AGENTS_KEY = "ai_studio_agents_v1";
  const ACTIVE_KEY = "ai_studio_active_agent_v1";

  // === ALMACENAMIENTO SEGURO DE API KEYS ===
  function guardarClaveSegura(storageKey, rawValue) {
    if (typeof rawValue !== "string") return false;
    const limpia = rawValue.trim();
    if (!limpia) {
      borrarClaveSegura(storageKey);
      return false;
    }
    try {
      window.localStorage.setItem(storageKey, limpia);
      return true;
    } catch (e) {
      console.warn("No se pudo guardar la clave en localStorage:", e);
      return false;
    }
  }

  function leerClaveSegura(storageKey) {
    try {
      const val = window.localStorage.getItem(storageKey);
      if (!val) return "";
      return val.trim();
    } catch (e) {
      console.warn("No se pudo leer la clave desde localStorage:", e);
      return "";
    }
  }

  function borrarClaveSegura(storageKey) {
    try {
      window.localStorage.removeItem(storageKey);
    } catch (e) {
      console.warn("No se pudo borrar la clave de localStorage:", e);
    }
  }

  function obtenerApiKeyActual() {
    const desdeStorage = leerClaveSegura(IA_KEY_STORAGE);
    if (desdeStorage) return desdeStorage;
    return (iaConfig.apiKey || "").trim();
  }

  function obtenerFishKeyActual() {
    const desdeStorage = leerClaveSegura(FISH_KEY_STORAGE);
    if (desdeStorage) return desdeStorage;
    return (iaConfig.fishKey || "").trim();
  }

  // === IndexedDB ===
  let db = null;
  function initDB() {
    return new Promise((resolve) => {
      const req = indexedDB.open("AIStudioMediaDB", 1);
      req.onupgradeneeded = (e) => {
        const database = e.target.result;
        if (!database.objectStoreNames.contains("media")) database.createObjectStore("media");
      };
      req.onsuccess = (e) => { db = e.target.result; resolve(); };
      req.onerror = () => resolve();
    });
  }

  function dbSet(key, val) {
    return new Promise((resolve) => {
      if (!db) return resolve();
      const tx = db.transaction("media", "readwrite");
      tx.objectStore("media").put(val, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  function dbGet(key) {
    return new Promise((resolve) => {
      if (!db) return resolve(null);
      const tx = db.transaction("media", "readonly");
      const req = tx.objectStore("media").get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  }

  function dbDelete(key) {
    return new Promise((resolve) => {
      if (!db) return resolve();
      const tx = db.transaction("media", "readwrite");
      tx.objectStore("media").delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  // === ESTADO GLOBAL ===
  let iaConfig = {
    provider: "gemini", endpoint: "", apiKey: "", model: "gemini-3.5-lite",
    memory: 8, voiceMode: "off", fishUrl: "https://api.fish.audio/v1/tts", fishKey: "", fishId: ""
  };

  let agents = [
    {
      id: "miku_default",
      name: "Miku Nakano",
      role: "Asistente principal",
      personality: "Eres Miku Nakano, una asistente personal tranquila, amable, un poco tímida pero muy inteligente y dedicada. Hablas en español natural y ayudas al usuario en su día a día.",
      fishId: "",
      visualMode: "vn",
      bgTheme: "azul",
      history: []
    }
  ];

  let activeAgentId = "miku_default";
  let activeSprites = {};
  let tieneFondoImagen = false;
  let estadoActual = "neutral";
  let estadoObjetivo = "neutral";
  let textoObjetivo = "";
  let estaEscribiendo = false;
  let estaHablandoAudio = false;
  let sesionActiva = true;
  let timerEscritura = null;
  let timerBoca = null;
  let audioPlayer = new Audio();
  let currentAudioUrl = null;

  // === DOM ===
  const bgLayerEl = document.getElementById("bg-layer");
  const bgGridEl = document.getElementById("bg-grid");
  const imgEl = document.getElementById("agent-sprite");
  const wrapEl = document.getElementById("char-wrap");
  const nameBadgeEl = document.getElementById("agent-name-badge");
  const textEl = document.getElementById("dialogue-text");
  const historyEl = document.getElementById("chat-history");
  const inputEl = document.getElementById("chat-input");
  const mainAppEl = document.getElementById("main-app");
  const closedScreenEl = document.getElementById("closed-screen");
  const statusDotEl = document.getElementById("status-dot");
  const drawerBackdrop = document.getElementById("drawer-backdrop");
  const micBtn = document.getElementById("btn-mic");
  const previewImgEl = document.getElementById("sprite-preview-img");
  const previewLabelEl = document.getElementById("sprite-preview-label");
  const emoSelectEl = document.getElementById("sprite-emotion-select");

  function getActiveAgent() {
    return agents.find(a => a.id === activeAgentId) || agents[0];
  }

  function cargarDatos() {
    try {
      const c = localStorage.getItem(CFG_KEY);
      if (c) {
        const parsedCfg = JSON.parse(c);
        iaConfig = Object.assign(iaConfig, parsedCfg);
        if (parsedCfg.apiKey && !leerClaveSegura(IA_KEY_STORAGE)) {
          guardarClaveSegura(IA_KEY_STORAGE, parsedCfg.apiKey);
        }
        if (parsedCfg.fishKey && !leerClaveSegura(FISH_KEY_STORAGE)) {
          guardarClaveSegura(FISH_KEY_STORAGE, parsedCfg.fishKey);
        }
      }
      iaConfig.apiKey = leerClaveSegura(IA_KEY_STORAGE);
      iaConfig.fishKey = leerClaveSegura(FISH_KEY_STORAGE);

      const a = localStorage.getItem(AGENTS_KEY);
      if (a) {
        const parsed = JSON.parse(a);
        if (Array.isArray(parsed) && parsed.length > 0) agents = parsed;
      }
      const act = localStorage.getItem(ACTIVE_KEY);
      if (act && agents.some(x => x.id === act)) activeAgentId = act;
    } catch (e) {}
  }

  function guardarIA() {
    try {
      const cfgSinClaves = Object.assign({}, iaConfig, { apiKey: "", fishKey: "" });
      localStorage.setItem(CFG_KEY, JSON.stringify(cfgSinClaves));
      guardarClaveSegura(IA_KEY_STORAGE, iaConfig.apiKey);
      guardarClaveSegura(FISH_KEY_STORAGE, iaConfig.fishKey);
    } catch (e) {}
  }

  function guardarAgentes() {
    try {
      localStorage.setItem(AGENTS_KEY, JSON.stringify(agents));
      localStorage.setItem(ACTIVE_KEY, activeAgentId);
    } catch (e) {}
  }

  // === TEMA DE COLOR Y PREVISUALIZACIÓN ===
  function aplicarTemaFondo(themeKey) {
    const key = BG_THEMES[themeKey] ? themeKey : "azul";
    const t = BG_THEMES[key];

    document.documentElement.style.setProperty("--bg-top", t.top);
    document.documentElement.style.setProperty("--bg-mid", t.mid);
    document.documentElement.style.setProperty("--bg-bot", t.bot);
    document.documentElement.style.setProperty("--accent", t.accent);
    document.documentElement.style.setProperty("--aura-color", t.aura);
    document.documentElement.style.setProperty("--panel-border", t.border);

    if (!tieneFondoImagen) {
      bgLayerEl.style.backgroundImage = `radial-gradient(circle at 50% 34%, ${t.aura} 0%, transparent 56%), linear-gradient(180deg, ${t.top} 0%, ${t.mid} 55%, ${t.bot} 100%)`;
      bgLayerEl.classList.remove("has-custom-bg");
      bgGridEl.style.display = "block";
    }

    document.querySelectorAll(".swatch").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.theme === key);
    });
  }

  function actualizarPrevisualizacion() {
    const emo = emoSelectEl.value || "neutral";
    const ruta = activeSprites[emo] || activeSprites.neutral || DEFAULT_SPRITES[emo] || DEFAULT_SPRITES.neutral;
    previewImgEl.src = ruta;
    previewLabelEl.textContent = emoSelectEl.options[emoSelectEl.selectedIndex]?.text || emo;
  }

  previewImgEl.onerror = function () {
    const fallback = activeSprites.neutral || DEFAULT_SPRITES.neutral;
    if (previewImgEl.getAttribute("src") !== fallback) {
      previewImgEl.src = fallback;
    }
  };

  async function cargarVisualesAgente() {
    const ag = getActiveAgent();
    nameBadgeEl.textContent = ag.name;
    inputEl.placeholder = "Escríbele a " + ag.name + "...";

    const bgData = await dbGet(ag.id + "_bg");
    if (bgData) {
      tieneFondoImagen = true;
      bgLayerEl.style.backgroundImage = `url(${bgData})`;
      bgLayerEl.classList.add("has-custom-bg");
      bgGridEl.style.display = "none";
      aplicarTemaFondo(ag.bgTheme || "azul");
    } else {
      tieneFondoImagen = false;
      aplicarTemaFondo(ag.bgTheme || "azul");
    }

    activeSprites = {};
    const emociones = Object.keys(DEFAULT_SPRITES);
    let customNeutral = await dbGet(ag.id + "_sprite_neutral");

    for (const emo of emociones) {
      const custom = await dbGet(ag.id + "_sprite_" + emo);
      if (custom) activeSprites[emo] = custom;
      else if (customNeutral) activeSprites[emo] = customNeutral;
      else activeSprites[emo] = DEFAULT_SPRITES[emo];
    }

    ponerSprite("neutral");
    actualizarPrevisualizacion();
    renderizarHistorialCorto();
    renderizarHistorialCompleto();
  }

  imgEl.onerror = function () {
    if (activeSprites.neutral && imgEl.src !== activeSprites.neutral) imgEl.src = activeSprites.neutral;
  };

  function renderizarHistorialCorto() {
    const ag = getActiveAgent();
    historyEl.innerHTML = "";
    (ag.history || []).slice(-4).forEach(item => {
      const div = document.createElement("div");
      div.className = "msg " + (item.role === "user" ? "user" : "miku");
      div.textContent = item.text;
      historyEl.appendChild(div);
    });
    historyEl.scrollTop = historyEl.scrollHeight;
  }

  function renderizarHistorialCompleto() {
    const ag = getActiveAgent();
    const listEl = document.getElementById("full-history-list");
    listEl.innerHTML = "";
    if (!ag.history || ag.history.length === 0) {
      listEl.innerHTML = '<span class="hint">Aún no hay mensajes con este agente.</span>';
      return;
    }
    ag.history.forEach(item => {
      const div = document.createElement("div");
      div.className = "hist-item";
      const autor = item.role === "user" ? "Tú" : ag.name;
      div.innerHTML = `<strong>${autor}</strong>${item.text.replace(/</g, "&lt;")}`;
      listEl.appendChild(div);
    });
  }

  function agregarAlHistorial(role, text) {
    if (!text) return;
    const ag = getActiveAgent();
    if (!ag.history) ag.history = [];
    ag.history.push({ role, text });
    if (ag.history.length > 40) ag.history = ag.history.slice(-40);
    guardarAgentes();
    renderizarHistorialCorto();
    renderizarHistorialCompleto();
  }

  function iniciarNuevoChat() {
    const ag = getActiveAgent();
    if (ag.history && ag.history.length > 0) {
      if (!confirm(`¿Iniciar un nuevo chat con ${ag.name}? Se limpiará la conversación actual.`)) return;
    }
    detenerTodoAudioYTexto();
    ag.history = [];
    guardarAgentes();
    renderizarHistorialCorto();
    renderizarHistorialCompleto();
    escribirTexto(`¡Listo! Empezamos una nueva conversación. ¿Qué necesitas?`, "alegre", true);
  }

  // === ANIMACIONES, BOCA Y AUDIO ===
  function normalizarEstado(valor) {
    if (!valor) return "neutral";
    const v = valor.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
    if (v === "timida" || v === "pena") return "verguenza";
    if (v === "tristeza") return "triste";
    if (v === "seria" || v === "enojo" || v === "molesta") return "enojada";
    return DEFAULT_SPRITES[v] ? v : "neutral";
  }

  function extraerEmocion(textoCrudo) {
    let estado = "neutral";
    let texto = (textoCrudo || "").trim();
    const match = texto.match(/^\s*\[([a-záéíóúñü\s]+)\]\s*/i);
    if (match) {
      estado = normalizarEstado(match[1]);
      texto = texto.slice(match[0].length).trim();
    }
    return { estado, texto };
  }

  function aplicarAuraYAnimacion(estado) {
    const ag = getActiveAgent();
    const temaAura = (BG_THEMES[ag.bgTheme] || BG_THEMES.azul).aura;
    const aura = (estado === "neutral") ? temaAura : (AURA_POR_EMOCION[estado] || temaAura);
    document.documentElement.style.setProperty("--aura-color", aura);
    wrapEl.classList.remove("anim-feliz", "anim-alegre", "anim-sorpresa", "anim-verguenza", "anim-enamorada", "anim-enojada", "anim-triste");
    if (["feliz", "alegre", "sorpresa", "verguenza", "enamorada", "enojada", "triste"].includes(estado)) {
      wrapEl.classList.add("anim-" + estado);
    }
  }

  function ponerSprite(estado) {
    if (!sesionActiva) return;
    const ruta = activeSprites[estado] || activeSprites.neutral || DEFAULT_SPRITES.neutral;
    if (imgEl.getAttribute("src") !== ruta) imgEl.src = ruta;
  }

  function iniciarAnimacionBoca() {
    if (timerBoca) return;
    let bocaAbierta = false;
    estadoActual = "hablando";
    statusDotEl.classList.add("talking");
    ponerSprite("hablando");
    timerBoca = setInterval(() => {
      if (!estaEscribiendo && !estaHablandoAudio) {
        detenerAnimacionBocaYFinalizar();
        return;
      }
      bocaAbierta = !bocaAbierta;
      ponerSprite(bocaAbierta ? "hablando" : "neutral");
    }, 145);
  }

  function detenerAnimacionBocaYFinalizar() {
    clearInterval(timerBoca);
    timerBoca = null;
    statusDotEl.classList.remove("talking");
    estadoActual = estadoObjetivo;
    aplicarAuraYAnimacion(estadoObjetivo);
    ponerSprite(estadoObjetivo);
  }

  function detenerTodoAudioYTexto() {
    clearInterval(timerEscritura);
    clearInterval(timerBoca);
    timerEscritura = null;
    timerBoca = null;
    estaEscribiendo = false;
    estaHablandoAudio = false;
    statusDotEl.classList.remove("talking");
    try { audioPlayer.pause(); audioPlayer.currentTime = 0; } catch (e) {}
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }

  function verificarFinHabla() {
    if (!estaEscribiendo && !estaHablandoAudio) detenerAnimacionBocaYFinalizar();
  }

  function escribirTexto(textoCompleto, estadoFinal = "neutral", animarBoca = true) {
    clearInterval(timerEscritura);
    textoObjetivo = textoCompleto;
    estadoObjetivo = estadoFinal;
    estaEscribiendo = true;
    aplicarAuraYAnimacion(animarBoca ? "neutral" : estadoFinal);
    textEl.textContent = "";

    if (animarBoca) iniciarAnimacionBoca();
    else ponerSprite(estadoFinal);

    let i = 0;
    timerEscritura = setInterval(() => {
      if (i < textoCompleto.length) {
        textEl.textContent += textoCompleto.charAt(i);
        i++;
      } else {
        clearInterval(timerEscritura);
        timerEscritura = null;
        estaEscribiendo = false;
        setTimeout(verificarFinHabla, 120);
      }
    }, 22);
  }

  // === VOZ ===
  function hablarNavegador(texto) {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(texto);
    utter.lang = "es-ES";
    utter.rate = 1.02;
    utter.onstart = () => { estaHablandoAudio = true; iniciarAnimacionBoca(); };
    utter.onend = () => { estaHablandoAudio = false; verificarFinHabla(); };
    utter.onerror = () => { estaHablandoAudio = false; verificarFinHabla(); };
    window.speechSynthesis.speak(utter);
  }

  async function prepararAudioFish(texto, fishId) {
    const fishKeyActual = obtenerFishKeyActual();
    if (iaConfig.voiceMode !== "fish" || !fishKeyActual || !iaConfig.fishUrl) return null;
    try {
      const bodyData = { text: texto, format: "mp3" };
      if (fishId) bodyData.reference_id = fishId.trim();
      const resp = await fetch(iaConfig.fishUrl.trim(), {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + fishKeyActual,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(bodyData)
      });
      if (!resp.ok) throw new Error("Fish HTTP " + resp.status);
      return URL.createObjectURL(await resp.blob());
    } catch (err) {
      return "FALLBACK_BROWSER";
    }
  }

  function reproducirAudioListo(audioUrl, textoFallback) {
    if (iaConfig.voiceMode === "off") return;
    if (iaConfig.voiceMode === "browser" || audioUrl === "FALLBACK_BROWSER") {
      hablarNavegador(textoFallback);
      return;
    }
    if (audioUrl) {
      if (currentAudioUrl) try { URL.revokeObjectURL(currentAudioUrl); } catch (e) {}
      currentAudioUrl = audioUrl;
      audioPlayer.src = audioUrl;
      estaHablandoAudio = true;
      iniciarAnimacionBoca();
      audioPlayer.onended = () => { estaHablandoAudio = false; verificarFinHabla(); };
      audioPlayer.onerror = () => { estaHablandoAudio = false; verificarFinHabla(); };
      audioPlayer.play().catch(() => { estaHablandoAudio = false; verificarFinHabla(); });
    }
  }

  // === CONSULTA UNIVERSAL A IA ===
  async function consultarIA() {
    const apiKeyActual = obtenerApiKeyActual();
    if (!apiKeyActual) {
      return "[pensando] Aún no has configurado tu API Key. Abre el Menú → pestaña «IA y Voz» para pegarla.";
    }
    const ag = getActiveAgent();
    const limite = Math.max(2, Math.min(20, parseInt(iaConfig.memory, 10) || 8));
    const contexto = (ag.history || []).slice(-limite);
    const systemPrompt = (ag.personality || "").trim() + REGLA_EMOCIONES;

    if (iaConfig.provider === "gemini") {
      const modelo = (iaConfig.model || "gemini-2.5-flash").trim();
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent?key=${encodeURIComponent(apiKeyActual)}`;
      const contents = contexto.map(m => ({ role: m.role === "user" ? "user" : "model", parts: [{ text: m.text }] }));
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: systemPrompt }] }, contents })
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error?.message || "HTTP " + resp.status);
      return data?.candidates?.[0]?.content?.parts?.[0]?.text || "[neutral] Sin respuesta.";
    } else {
      const endpoint = (iaConfig.endpoint || PROVIDER_DEFAULTS[iaConfig.provider]?.endpoint || "").trim();
      const modelo = (iaConfig.model || PROVIDER_DEFAULTS[iaConfig.provider]?.model || "gpt-4o-mini").trim();
      const messages = [{ role: "system", content: systemPrompt }];
      contexto.forEach(m => messages.push({ role: m.role === "user" ? "user" : "assistant", content: m.text }));
      const resp = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + apiKeyActual },
        body: JSON.stringify({ model: modelo, messages })
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error?.message || "HTTP " + resp.status);
      return data?.choices?.[0]?.message?.content || "[neutral] Sin respuesta.";
    }
  }

  async function enviarMensaje(e) {
    e.preventDefault();
    const msg = inputEl.value.trim();
    if (!msg) return;
    inputEl.value = "";
    detenerTodoAudioYTexto();
    if (iaConfig.voiceMode === "fish") try { audioPlayer.load(); } catch (err) {}

    agregarAlHistorial("user", msg);
    estadoActual = "pensando";
    aplicarAuraYAnimacion("pensando");
    ponerSprite("pensando");
    textEl.textContent = "Pensando...";

    try {
      const ag = getActiveAgent();
      const respuestaCruda = await consultarIA();
      const { estado, texto } = extraerEmocion(respuestaCruda);
      let audioUrl = null;
      if (iaConfig.voiceMode === "fish") {
        audioUrl = await prepararAudioFish(texto, ag.fishId || iaConfig.fishId);
      }
      agregarAlHistorial("assistant", texto);
      escribirTexto(texto, estado, true);
      reproducirAudioListo(audioUrl, texto);
    } catch (err) {
      escribirTexto("Error con la API: " + err.message, "triste", true);
    }
  }

  // === MENÚ LATERAL Y FORMULARIOS ===
  function renderizarListaAgentes() {
    const container = document.getElementById("agents-list");
    container.innerHTML = "";
    agents.forEach(ag => {
      const card = document.createElement("div");
      card.className = "agent-card" + (ag.id === activeAgentId ? " active" : "");
      card.innerHTML = `
        <div class="agent-info">
          <strong>${ag.name}</strong>
          <span>${ag.role || "Agente personalizado"}</span>
        </div>
        ${agents.length > 1 ? `<button type="button" class="btn btn-close btn-sm btn-del-ag" data-id="${ag.id}">Borrar</button>` : ""}
      `;
      card.addEventListener("click", async (ev) => {
        if (ev.target.classList.contains("btn-del-ag")) {
          ev.stopPropagation();
          if (confirm(`¿Eliminar a ${ag.name}?`)) {
            agents = agents.filter(x => x.id !== ag.id);
            if (activeAgentId === ag.id) activeAgentId = agents[0].id;
            guardarAgentes();
            await cambiarAgenteActivo(activeAgentId);
          }
          return;
        }
        await cambiarAgenteActivo(ag.id);
        cerrarMenu();
      });
      container.appendChild(card);
    });
  }

  async function cambiarAgenteActivo(id) {
    detenerTodoAudioYTexto();
    activeAgentId = id;
    guardarAgentes();
    await cargarVisualesAgente();
    poblarFormularioAgente();
    renderizarListaAgentes();
    escribirTexto(`Hola, soy ${getActiveAgent().name}. ¿En qué te ayudo?`, "alegre", true);
  }

  function poblarFormularioAgente() {
    const ag = getActiveAgent();
    document.getElementById("ag-name").value = ag.name || "";
    document.getElementById("ag-role").value = ag.role || "";
    document.getElementById("ag-personality").value = ag.personality || "";
    document.getElementById("ag-fish-id").value = ag.fishId || "";
    document.getElementById("ag-visual-mode").value = ag.visualMode || "vn";
    aplicarTemaFondo(ag.bgTheme || "azul");
    actualizarPrevisualizacion();
  }

  function actualizarEstadoClaves(mensaje = "") {
    const statusEl = document.getElementById("ia-key-status");
    if (!statusEl) return;
    const tieneIa = Boolean(leerClaveSegura(IA_KEY_STORAGE));
    const tieneFish = Boolean(leerClaveSegura(FISH_KEY_STORAGE));
    const resumen = `IA: ${tieneIa ? "guardada aquí" : "sin clave"} · Fish Audio: ${tieneFish ? "guardada aquí" : "sin clave"}`;
    statusEl.textContent = mensaje ? `${mensaje} (${resumen})` : resumen;
  }

  function ocultarInputClave() {
    const el = document.getElementById("cfg-apikey");
    if (el) el.type = "password";
  }

  function poblarFormularioIA() {
    ocultarInputClave();
    document.getElementById("cfg-provider").value = iaConfig.provider;
    document.getElementById("cfg-endpoint").value = iaConfig.endpoint || PROVIDER_DEFAULTS[iaConfig.provider]?.endpoint || "";
    document.getElementById("cfg-apikey").value = leerClaveSegura(IA_KEY_STORAGE);
    document.getElementById("cfg-model").value = iaConfig.model;
    document.getElementById("cfg-memory").value = iaConfig.memory;
    document.getElementById("cfg-voice-mode").value = iaConfig.voiceMode;
    document.getElementById("cfg-fish-url").value = iaConfig.fishUrl;
    document.getElementById("cfg-fish-key").value = leerClaveSegura(FISH_KEY_STORAGE);
    document.getElementById("cfg-fish-id").value = iaConfig.fishId || "";
    actualizarVisibilidadIA();
    actualizarEstadoClaves();
  }

  function actualizarVisibilidadIA() {
    document.getElementById("wrap-endpoint").style.display = (document.getElementById("cfg-provider").value === "gemini") ? "none" : "flex";
    document.getElementById("wrap-fish").style.display = (document.getElementById("cfg-voice-mode").value === "fish") ? "flex" : "none";
  }

  function abrirMenu() {
    renderizarListaAgentes();
    poblarFormularioAgente();
    poblarFormularioIA();
    renderizarHistorialCompleto();
    drawerBackdrop.classList.add("open");
  }

  function cerrarMenu() {
    ocultarInputClave();
    drawerBackdrop.classList.remove("open");
  }

  function leerArchivoImagen(file) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(file);
    });
  }

  // === EVENTOS ===
  document.getElementById("btn-menu").addEventListener("click", abrirMenu);
  document.getElementById("btn-new-chat").addEventListener("click", iniciarNuevoChat);
  document.getElementById("btn-close-drawer").addEventListener("click", cerrarMenu);
  drawerBackdrop.addEventListener("click", (e) => { if (e.target === drawerBackdrop) cerrarMenu(); });
  const sideHelpBtn = document.getElementById("btn-side-help");
  const helpBackdropEl = document.getElementById("help-backdrop");
  const closeHelpBtn = document.getElementById("btn-close-help");

  function abrirAyudaLateral() {
    if (!helpBackdropEl) return;
    helpBackdropEl.hidden = false;
    requestAnimationFrame(() => {
      helpBackdropEl.classList.add("open");
    });
  }

  function cerrarAyudaLateral() {
    if (!helpBackdropEl) return;
    helpBackdropEl.classList.remove("open");
    setTimeout(() => {
      if (!helpBackdropEl.classList.contains("open")) {
        helpBackdropEl.hidden = true;
      }
    }, 250);
  }

  if (sideHelpBtn) sideHelpBtn.addEventListener("click", abrirAyudaLateral);
  if (closeHelpBtn) closeHelpBtn.addEventListener("click", cerrarAyudaLateral);
  if (helpBackdropEl) {
    helpBackdropEl.addEventListener("click", (e) => {
      if (e.target === helpBackdropEl) cerrarAyudaLateral();
    });
  }
  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(btn.dataset.tab).classList.add("active");
      if (btn.dataset.tab === "tab-personalizar") {
        actualizarPrevisualizacion();
      }
    });
  });

  // Selector de colores nativos (aplicación inmediata)
  document.getElementById("color-swatches").addEventListener("click", (e) => {
    const btn = e.target.closest(".swatch");
    if (!btn) return;
    const theme = btn.dataset.theme;
    const ag = getActiveAgent();
    ag.bgTheme = theme;
    tieneFondoImagen = false;
    guardarAgentes();
    aplicarTemaFondo(theme);
    dbDelete(ag.id + "_bg");
  });

  // Previsualización inmediata al cambiar el selector de emoción
  emoSelectEl.addEventListener("change", actualizarPrevisualizacion);
  emoSelectEl.addEventListener("input", actualizarPrevisualizacion);

  document.getElementById("btn-new-agent").addEventListener("click", async () => {
    const nombre = prompt("Nombre del nuevo agente (ej. Alya, Jarvis):");
    if (!nombre || !nombre.trim()) return;
    const nuevo = {
      id: "ag_" + Date.now(),
      name: nombre.trim(),
      role: "Agente personalizado",
      personality: `Eres ${nombre.trim()}, un asistente inteligente y amable que responde en español natural.`,
      fishId: "",
      visualMode: "vn",
      bgTheme: "azul",
      history: []
    };
    agents.push(nuevo);
    await cambiarAgenteActivo(nuevo.id);
    document.querySelector('[data-tab="tab-personalizar"]').click();
  });

  document.getElementById("btn-save-agent").addEventListener("click", async () => {
    const ag = getActiveAgent();
    ag.name = document.getElementById("ag-name").value.trim() || "Agente";
    ag.role = document.getElementById("ag-role").value.trim();
    ag.personality = document.getElementById("ag-personality").value.trim();
    ag.fishId = document.getElementById("ag-fish-id").value.trim();
    guardarAgentes();
    await cargarVisualesAgente();
    renderizarListaAgentes();
    cerrarMenu();
    escribirTexto("¡Perfil actualizado!", "feliz", true);
  });

  document.getElementById("upload-bg").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const dataUrl = await leerArchivoImagen(file);
    await dbSet(getActiveAgent().id + "_bg", dataUrl);
    await cargarVisualesAgente();
    e.target.value = "";
  });

  document.getElementById("btn-reset-bg").addEventListener("click", async () => {
    tieneFondoImagen = false;
    await dbDelete(getActiveAgent().id + "_bg");
    aplicarTemaFondo(getActiveAgent().bgTheme || "azul");
  });

  document.getElementById("upload-sprite").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const emo = emoSelectEl.value;
    const dataUrl = await leerArchivoImagen(file);
    await dbSet(getActiveAgent().id + "_sprite_" + emo, dataUrl);
    await cargarVisualesAgente();
    ponerSprite(emo);
    actualizarPrevisualizacion();
    e.target.value = "";
  });

  document.getElementById("btn-reset-sprites").addEventListener("click", async () => {
    const id = getActiveAgent().id;
    for (const emo of Object.keys(DEFAULT_SPRITES)) {
      await dbDelete(id + "_sprite_" + emo);
    }
    await cargarVisualesAgente();
  });

  document.getElementById("btn-clear-history").addEventListener("click", iniciarNuevoChat);

  document.getElementById("cfg-provider").addEventListener("change", (e) => {
    const def = PROVIDER_DEFAULTS[e.target.value];
    if (def) {
      document.getElementById("cfg-model").value = def.model;
      document.getElementById("cfg-endpoint").value = def.endpoint;
    }
    actualizarVisibilidadIA();
  });

  document.getElementById("cfg-voice-mode").addEventListener("change", actualizarVisibilidadIA);

  document.getElementById("btn-toggle-key").addEventListener("click", () => {
    const el = document.getElementById("cfg-apikey");
    el.type = (el.type === "password") ? "text" : "password";
  });

  document.getElementById("btn-clear-apikey").addEventListener("click", () => {
    borrarClaveSegura(IA_KEY_STORAGE);
    iaConfig.apiKey = "";
    document.getElementById("cfg-apikey").value = "";
    ocultarInputClave();
    actualizarEstadoClaves("Clave de IA borrada");
  });

  document.getElementById("btn-clear-fish-key").addEventListener("click", () => {
    borrarClaveSegura(FISH_KEY_STORAGE);
    iaConfig.fishKey = "";
    document.getElementById("cfg-fish-key").value = "";
    actualizarEstadoClaves("Clave de Fish Audio borrada");
  });

  document.getElementById("btn-save-ia").addEventListener("click", () => {
    iaConfig.provider = document.getElementById("cfg-provider").value;
    iaConfig.endpoint = document.getElementById("cfg-endpoint").value.trim();
    iaConfig.apiKey = document.getElementById("cfg-apikey").value.trim();
    iaConfig.model = document.getElementById("cfg-model").value.trim() || PROVIDER_DEFAULTS[iaConfig.provider].model;
    iaConfig.memory = parseInt(document.getElementById("cfg-memory").value, 10) || 8;
    iaConfig.voiceMode = document.getElementById("cfg-voice-mode").value;
    iaConfig.fishUrl = document.getElementById("cfg-fish-url").value.trim() || "https://api.fish.audio/v1/tts";
    iaConfig.fishKey = document.getElementById("cfg-fish-key").value.trim();
    iaConfig.fishId = document.getElementById("cfg-fish-id").value.trim();
    guardarIA();
    ocultarInputClave();
    cerrarMenu();
    escribirTexto("Configuración de IA guardada.", "feliz", true);
  });

  document.getElementById("btn-cerrar").addEventListener("click", () => {
    sesionActiva = false;
    detenerTodoAudioYTexto();
    mainAppEl.style.display = "none";
    closedScreenEl.style.display = "flex";
  });

  document.getElementById("btn-reabrir").addEventListener("click", () => {
    sesionActiva = true;
    closedScreenEl.style.display = "none";
    mainAppEl.style.display = "flex";
    escribirTexto("Aquí estoy de nuevo.", "neutral", true);
  });

  textEl.addEventListener("click", () => {
    if (!estaEscribiendo) return;
    clearInterval(timerEscritura);
    timerEscritura = null;
    estaEscribiendo = false;
    textEl.textContent = textoObjetivo;
    verificarFinHabla();
  });

    const helpToggleBtn = document.getElementById("btn-toggle-help");
  const helpBoxEl = document.getElementById("help-keys-box");
  if (helpToggleBtn && helpBoxEl) {
    helpToggleBtn.addEventListener("click", () => {
      const seraVisible = helpBoxEl.hidden;
      helpBoxEl.hidden = !seraVisible;
      helpToggleBtn.setAttribute("aria-expanded", String(seraVisible));
      helpToggleBtn.textContent = seraVisible ? "Ocultar ayuda" : "Ayuda";
    });
  }
  document.getElementById("chat-form").addEventListener("submit", enviarMensaje);

  // Micrófono
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SpeechRecognition) {
    const recognition = new SpeechRecognition();
    recognition.lang = "es-MX";
    recognition.interimResults = false;
    let escuchando = false;
    recognition.onstart = () => { escuchando = true; micBtn.classList.add("listening"); };
    recognition.onend = () => { escuchando = false; micBtn.classList.remove("listening"); };
    recognition.onresult = (e) => {
      const t = e.results[0][0].transcript;
      if (t) { inputEl.value = t; document.getElementById("chat-form").requestSubmit(); }
    };
    recognition.onerror = () => { escuchando = false; micBtn.classList.remove("listening"); };
    micBtn.addEventListener("click", () => escuchando ? recognition.stop() : recognition.start());
  } else {
    micBtn.style.display = "none";
  }

  // Parpadeo automático
  setInterval(() => {
    if (sesionActiva && estadoActual === "neutral" && !estaEscribiendo && !estaHablandoAudio) {
      ponerSprite("parpadeo");
      setTimeout(() => {
        if (sesionActiva && estadoActual === "neutral" && !estaEscribiendo && !estaHablandoAudio) {
          ponerSprite("neutral");
        }
      }, 150);
    }
  }, 4200);

  // Arranque
  (async function start() {
    await initDB();
    cargarDatos();
    await cargarVisualesAgente();
    if (!obtenerApiKeyActual()) {
      escribirTexto("¡Bienvenido! Abre el Menú → «IA y Voz» para pegar tu API Key y empezar.", "alegre", true);
    } else {
      escribirTexto(`¡Hola! Soy ${getActiveAgent().name}. ¿En qué trabajamos hoy?`, "alegre", true);
    }
  })();
})();
