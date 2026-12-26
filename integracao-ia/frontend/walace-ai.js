/* WalaceAI frontend adapter — opt-in only; no UI side effects. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.WalaceAI = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const STORAGE_KEY = "walaceAI.config.v1";
  const MAX = Object.freeze({ contexto: 120, acao: 48, palavra: 96, resposta_usuario: 120 });
  // Exact pose contract from the guide/backend; app-internal talk/talkc are not API poses.
  const POSES = new Set(["idle", "happy", "think", "oops", "wave"]);
  const DEFAULT_TIMEOUT_MS = 4500;

  function createWalaceAI(options) {
    options = options || {};
    const fetcher = options.fetch || (typeof fetch === "function" ? fetch.bind(globalThis) : null);
    const storage = options.storage === undefined
      ? (typeof localStorage !== "undefined" ? localStorage : null)
      : options.storage;
    const getAudioMap = options.getAudioMap || function () {
      return typeof globalThis !== "undefined" && globalThis.AUD && typeof globalThis.AUD === "object"
        ? globalThis.AUD : Object.create(null);
    };
    const timeoutMs = Number.isFinite(options.timeoutMs) ? Math.max(50, Math.min(options.timeoutMs, 15000)) : DEFAULT_TIMEOUT_MS;
    let enabled = false; // Always OFF at page load; activation must be explicit in this runtime.
    let endpoint = loadEndpoint();
    let requestId = 0;

    function validEndpoint(value) {
      if (typeof value !== "string" || value.length > 2048) return false;
      try {
        const u = new URL(value);
        if (u.protocol !== "https:" || u.username || u.password || u.search || u.hash) return false;
        if (u.pathname.replace(/\/$/, "") !== "/api/fala") return false;
        const host = u.hostname.toLowerCase();
        if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host === "0.0.0.0" || host === "::1") return false;
        if (/^(10\.|127\.|192\.168\.|169\.254\.)/.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host)) return false;
        return true;
      } catch (_) { return false; }
    }

    function loadEndpoint() {
      try {
        if (!storage) return null;
        const raw = storage.getItem(STORAGE_KEY);
        if (!raw) return null;
        const saved = JSON.parse(raw);
        return saved && validEndpoint(saved.endpoint) ? saved.endpoint : null;
      } catch (_) { return null; }
    }

    function saveEndpoint(value) {
      try {
        if (!storage) return;
        if (value) storage.setItem(STORAGE_KEY, JSON.stringify({ endpoint: value }));
        else storage.removeItem(STORAGE_KEY);
      } catch (_) { /* Storage failure must not break the offline app. */ }
    }

    function configure(config) {
      config = config || {};
      if (Object.prototype.hasOwnProperty.call(config, "endpoint")) {
        if (config.endpoint === null || config.endpoint === "") {
          endpoint = null;
          enabled = false;
          saveEndpoint(null);
        } else {
          if (!validEndpoint(config.endpoint)) throw new TypeError("A URL HTTPS de proxy /api/fala é obrigatória.");
          endpoint = new URL(config.endpoint).href;
          saveEndpoint(endpoint);
        }
      }
      if (config.enabled === true) {
        if (!endpoint || !validEndpoint(endpoint)) throw new TypeError("Configure primeiro o proxy HTTPS /api/fala.");
        enabled = true;
      } else if (config.enabled === false) {
        enabled = false;
      }
      requestId++; // Discard any result already in flight after a setting change.
      return getConfig();
    }

    function activate(proxyUrl) {
      return configure({ endpoint: proxyUrl, enabled: true });
    }
    function deactivate() {
      enabled = false;
      requestId++;
      return getConfig();
    }
    function getConfig() {
      return Object.freeze({ enabled: enabled, endpoint: endpoint });
    }
    function cancelPending() {
      requestId++;
    }

    function cleanInput(value, maxLength) {
      if (value === null || value === undefined) return "";
      if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") return "";
      return String(value).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLength);
    }

    function makePayload(args) {
      let fields;
      if (args.length === 1 && args[0] && typeof args[0] === "object" && !Array.isArray(args[0])) fields = args[0];
      else fields = { contexto: args[0], acao: args[1], palavra: args[2], resposta_usuario: args[3] };
      return {
        contexto: cleanInput(fields.contexto, MAX.contexto),
        acao: cleanInput(fields.acao, MAX.acao),
        palavra: cleanInput(fields.palavra, MAX.palavra),
        // PDF caller uses camelCase; the backend wire contract is snake_case.
        resposta_usuario: cleanInput(fields.resposta_usuario !== undefined ? fields.resposta_usuario : fields.respostaUsuario, MAX.resposta_usuario)
      };
    }

    function validateResponse(data) {
      if (!data || typeof data !== "object" || Array.isArray(data)) return null;
      if (typeof data.fala_pt !== "string" || typeof data.frase_en !== "string" || typeof data.pose !== "string" || typeof data.tem_audio_offline !== "boolean") return null;
      const fala_pt = data.fala_pt.trim();
      const frase_en = data.frase_en.trim();
      if (!fala_pt || fala_pt.length > 240 || frase_en.length > 240 || !POSES.has(data.pose)) return null;
      let audio_key = null;
      const aud = getAudioMap();
      if (typeof data.audio_key === "string" && data.audio_key.length <= 80 &&
          Object.prototype.hasOwnProperty.call(aud || {}, data.audio_key) && aud[data.audio_key] &&
          data.audio_key.toLowerCase().replace(/[^a-z0-9 ]/g, "").trim() === frase_en.toLowerCase().replace(/[^a-z0-9 ]/g, "").trim()) {
        audio_key = data.audio_key;
      }
      return Object.freeze({
        fala_pt: fala_pt,
        frase_en: frase_en,
        pose: data.pose,
        audio_key: audio_key,
        tem_audio_offline: !!(data.tem_audio_offline && audio_key)
      });
    }

    async function gerarFala() {
      const payload = makePayload(arguments);
      if (!enabled || !endpoint || !validEndpoint(endpoint) || !fetcher) return null;
      const thisRequest = ++requestId;
      let timer;
      let controller;
      try {
        controller = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timeout = new Promise(function (_, reject) {
          timer = setTimeout(function () {
            if (controller) controller.abort();
            reject(new Error("timeout"));
          }, timeoutMs);
        });
        const operation = (async function () {
          const response = await fetcher(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Accept": "application/json" },
            body: JSON.stringify(payload),
            signal: controller ? controller.signal : undefined,
            credentials: "omit",
            referrerPolicy: "no-referrer",
            cache: "no-store"
          });
          if (!response || response.ok !== true || typeof response.json !== "function") return null;
          return validateResponse(await response.json());
        })();
        const result = await Promise.race([operation, timeout]);
        return thisRequest === requestId ? result : null;
      } catch (_) {
        return null;
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    async function reagir(contexto, acao, palavra, resposta_usuario, falaPadrao) {
      let requestArgs;
      if (arguments.length === 1 && contexto && typeof contexto === "object" && !Array.isArray(contexto)) {
        const input = contexto;
        falaPadrao = input.falaPadrao;
        requestArgs = {
          contexto: input.contexto,
          acao: input.acao,
          palavra: input.palavra,
          respostaUsuario: input.respostaUsuario !== undefined ? input.respostaUsuario : input.resposta_usuario
        };
      } else {
        requestArgs = { contexto: contexto, acao: acao, palavra: palavra, resposta_usuario: resposta_usuario };
      }
      const result = await gerarFala(requestArgs);
      if (!result) {
        try {
          if (typeof falaPadrao === "function") await falaPadrao();
          else if (typeof falaPadrao === "string" && falaPadrao.trim()) {
            const talker = options.talk || (typeof globalThis !== "undefined" && typeof globalThis.talk === "function" ? globalThis.talk : null);
            const sayer = options.say || (typeof globalThis !== "undefined" && typeof globalThis.say === "function" ? globalThis.say : null);
            if (talker) talker(falaPadrao);
            if (sayer) sayer(falaPadrao);
          }
        } catch (_) { /* Fallback failures must not break the offline flow. */ }
      }
      return result;
    }

    return Object.freeze({ configure, activate, deactivate, getConfig, cancelPending, gerarFala, reagir });
  }

  const defaultInstance = createWalaceAI();
  return Object.freeze({
    createWalaceAI: createWalaceAI,
    configure: defaultInstance.configure,
    activate: defaultInstance.activate,
    deactivate: defaultInstance.deactivate,
    getConfig: defaultInstance.getConfig,
    cancelPending: defaultInstance.cancelPending,
    gerarFala: defaultInstance.gerarFala,
    reagir: defaultInstance.reagir
  });
});
