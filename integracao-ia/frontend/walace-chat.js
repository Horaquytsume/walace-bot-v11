(function () {
  "use strict";

  if (window.__walaceChatLoaded) return;
  window.__walaceChatLoaded = true;

  var MAX_TURNOS = 8;
  var TIMEOUT_MS = 35000;
  var historico = [];
  var falando = false;
  var ouvindo = false;
  var recognition = null;
  var pulsoTimer = null;

  function obterEndpointChat() {
    try {
      if (window.WalaceAI && typeof window.WalaceAI.getConfig === "function") {
        var cfg = window.WalaceAI.getConfig();
        if (cfg && typeof cfg.endpoint === "string" && cfg.endpoint.trim()) {
          return cfg.endpoint.trim().replace(/\/api\/fala\/?$/i, "/api/chat");
        }
      }
    } catch (_) {}
    return "";
  }

  function injetarEstilos() {
    if (document.getElementById("walace-chat-styles")) return;
    var style = document.createElement("style");
    style.id = "walace-chat-styles";
    style.textContent = [
      "#walace-chat-toggle{position:fixed;right:18px;bottom:18px;z-index:9998;display:flex;align-items:center;gap:8px;padding:12px 18px;border:none;border-radius:999px;background:linear-gradient(135deg,#0ea5e9,#2563eb);color:#fff;font:600 14px/1 system-ui,-apple-system,sans-serif;box-shadow:0 8px 24px rgba(14,165,233,.4);cursor:pointer;transition:transform .2s,box-shadow .2s}",
      "#walace-chat-toggle:hover{transform:translateY(-2px);box-shadow:0 12px 28px rgba(14,165,233,.5)}",
      "#walace-chat-panel{position:fixed;right:18px;bottom:76px;z-index:9999;width:330px;max-width:calc(100vw - 24px);max-height:72vh;display:none;flex-direction:column;background:rgba(15,23,42,.96);border:1px solid rgba(56,189,248,.35);border-radius:16px;color:#e2e8f0;font:14px/1.4 system-ui,-apple-system,sans-serif;box-shadow:0 16px 40px rgba(0,0,0,.55);overflow:hidden;backdrop-filter:blur(10px)}",
      "#walace-chat-panel.wc-open{display:flex}",
      ".wc-header{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;background:rgba(2,132,199,.18);border-bottom:1px solid rgba(56,189,248,.2)}",
      ".wc-title{font-weight:700;font-size:14px;color:#7dd3fc}",
      ".wc-close{background:none;border:none;color:#94a3b8;font-size:20px;line-height:1;cursor:pointer;padding:0 4px}",
      ".wc-visor{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:10px;background:#020617;border-bottom:1px solid rgba(56,189,248,.18)}",
      ".wc-mouth{display:flex;align-items:center;justify-content:center;gap:4px;height:28px;padding:0 14px;border-radius:999px;border:1px solid rgba(56,189,248,.3);background:rgba(15,23,42,.9);transition:border-color .15s,box-shadow .15s}",
      ".wc-mouth .wc-bar{width:6px;height:6px;border-radius:4px;background:#38bdf8;opacity:.55;transition:height .08s ease,opacity .1s ease,background .1s ease}",
      ".wc-mouth.wc-speaking{border-color:#22d3ee;box-shadow:0 0 12px rgba(34,211,238,.55)}",
      ".wc-mouth.wc-speaking .wc-bar{opacity:1;background:#22d3ee}",
      ".wc-mouth.wc-pulse .wc-bar:nth-child(odd){height:20px}",
      ".wc-mouth.wc-pulse .wc-bar:nth-child(even){height:12px}",
      ".wc-mouth.wc-listening{border-color:#f43f5e;box-shadow:0 0 12px rgba(244,63,94,.45)}",
      ".wc-mouth.wc-listening .wc-bar{background:#fb7185;opacity:1;animation:wcListen .6s ease-in-out infinite alternate}",
      "@keyframes wcListen{from{height:6px}to{height:18px}}",
      ".wc-status{font-size:11px;color:#94a3b8;min-height:14px}",
      ".wc-msgs{flex:1;overflow-y:auto;padding:10px 12px;display:flex;flex-direction:column;gap:8px;min-height:150px;max-height:300px}",
      ".wc-msg{padding:8px 10px;border-radius:10px;font-size:13px;word-break:break-word}",
      ".wc-msg-user{align-self:flex-end;background:#1d4ed8;color:#fff;max-width:85%}",
      ".wc-msg-bot{align-self:flex-start;background:#1e293b;border:1px solid rgba(56,189,248,.22);color:#e2e8f0;max-width:90%}",
      ".wc-en{margin-top:4px;font-size:12px;color:#7dd3fc;font-style:italic}",
      ".wc-controls{display:flex;gap:6px;padding:10px;border-top:1px solid rgba(56,189,248,.2);background:rgba(15,23,42,.95)}",
      ".wc-input{flex:1;min-width:0;padding:8px 10px;border:1px solid #334155;border-radius:8px;background:#0f172a;color:#f8fafc;font:inherit;outline:none}",
      ".wc-input:focus{border-color:#38bdf8}",
      ".wc-btn{padding:8px 10px;border:none;border-radius:8px;background:#0284c7;color:#fff;font:600 12px/1 system-ui,sans-serif;cursor:pointer;white-space:nowrap}",
      ".wc-btn:hover{background:#0369a1}",
      ".wc-btn:disabled{opacity:.5;cursor:not-allowed}",
      ".wc-btn-mic{background:#334155}",
      ".wc-btn-mic.wc-active{background:#e11d48}",
      ".wc-btn-stop{background:#475569}",
      "model-viewer.walace-falando{animation:walaceGesticula 1.4s ease-in-out infinite alternate;transform-origin:center bottom}",
      "@keyframes walaceGesticula{0%{transform:translateY(0) rotate(0deg)}50%{transform:translateY(-4px) rotate(-1deg)}100%{transform:translateY(-2px) rotate(1deg)}}"
    ].join("\n");
    document.head.appendChild(style);
  }

  function criarUI() {
    if (document.getElementById("walace-chat-toggle")) return;
    injetarEstilos();

    var toggle = document.createElement("button");
    toggle.id = "walace-chat-toggle";
    toggle.type = "button";
    toggle.textContent = "Falar com Walace";

    var panel = document.createElement("div");
    panel.id = "walace-chat-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Conversa com Walace");

    var header = document.createElement("div");
    header.className = "wc-header";
    var title = document.createElement("span");
    title.className = "wc-title";
    title.textContent = "Walace IA";
    var closeBtn = document.createElement("button");
    closeBtn.className = "wc-close";
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "Fechar conversa");
    closeBtn.textContent = "\u00d7";
    header.appendChild(title);
    header.appendChild(closeBtn);

    var visor = document.createElement("div");
    visor.className = "wc-visor";
    var mouth = document.createElement("div");
    mouth.className = "wc-mouth";
    for (var i = 0; i < 7; i++) {
      var bar = document.createElement("span");
      bar.className = "wc-bar";
      mouth.appendChild(bar);
    }
    var statusEl = document.createElement("div");
    statusEl.className = "wc-status";
    statusEl.textContent = "Pronto para conversar";
    visor.appendChild(mouth);
    visor.appendChild(statusEl);

    var msgs = document.createElement("div");
    msgs.className = "wc-msgs";

    var controls = document.createElement("form");
    controls.className = "wc-controls";
    var input = document.createElement("input");
    input.className = "wc-input";
    input.type = "text";
    input.placeholder = "Digite sua mensagem...";
    input.autocomplete = "off";

    var micBtn = document.createElement("button");
    micBtn.className = "wc-btn wc-btn-mic";
    micBtn.type = "button";
    micBtn.title = "Falar pelo microfone";
    micBtn.textContent = "\ud83c\udfa4";

    var sendBtn = document.createElement("button");
    sendBtn.className = "wc-btn";
    sendBtn.type = "submit";
    sendBtn.textContent = "Enviar";

    var stopBtn = document.createElement("button");
    stopBtn.className = "wc-btn wc-btn-stop";
    stopBtn.type = "button";
    stopBtn.title = "Parar fala";
    stopBtn.textContent = "Parar fala";

    controls.appendChild(micBtn);
    controls.appendChild(input);
    controls.appendChild(sendBtn);
    controls.appendChild(stopBtn);

    panel.appendChild(header);
    panel.appendChild(visor);
    panel.appendChild(msgs);
    panel.appendChild(controls);

    document.body.appendChild(toggle);
    document.body.appendChild(panel);

    function setGesticulacao(ativo) {
      var viewers = document.querySelectorAll("model-viewer");
      for (var j = 0; j < viewers.length; j++) {
        if (ativo) {
          viewers[j].classList.add("walace-falando");
        } else {
          viewers[j].classList.remove("walace-falando");
        }
      }
    }

    function iniciarPulsoBoca() {
      falando = true;
      mouth.classList.add("wc-speaking");
      setGesticulacao(true);
      if (pulsoTimer) clearInterval(pulsoTimer);
      pulsoTimer = setInterval(function () {
        if (falando) mouth.classList.toggle("wc-pulse");
      }, 160);
    }

    function pararPulsoBoca() {
      falando = false;
      mouth.classList.remove("wc-speaking", "wc-pulse");
      setGesticulacao(false);
      if (pulsoTimer) {
        clearInterval(pulsoTimer);
        pulsoTimer = null;
      }
    }

    function pararFala() {
      try {
        if (window.speechSynthesis) window.speechSynthesis.cancel();
      } catch (_) {}
      pararPulsoBoca();
      statusEl.textContent = ouvindo ? "Ouvindo..." : "Pronto para conversar";
    }

    function falarResposta(falaPt, fraseEn, pose) {
      pararFala();

      if (pose && typeof window.mood === "function") {
        try { window.mood(pose, true); } catch (_) {}
      }
      if (falaPt && typeof window.talk === "function") {
        try { window.talk(falaPt); } catch (_) {}
      }

      if (!window.speechSynthesis) return;

      var fila = [];
      if (falaPt) fila.push({ texto: String(falaPt), lang: "pt-BR" });
      if (fraseEn) fila.push({ texto: String(fraseEn), lang: "en-US" });
      if (!fila.length) return;

      var idx = 0;
      function falarProximo() {
        if (idx >= fila.length) {
          pararPulsoBoca();
          statusEl.textContent = "Pronto para conversar";
          return;
        }
        var item = fila[idx++];
        var utter = new SpeechSynthesisUtterance(item.texto);
        utter.lang = item.lang;
        utter.onstart = function () {
          statusEl.textContent = item.lang === "en-US" ? "Falando (EN)..." : "Falando...";
          iniciarPulsoBoca();
        };
        utter.onboundary = function () {
          mouth.classList.toggle("wc-pulse");
        };
        utter.onerror = function () {
          falarProximo();
        };
        utter.onend = function () {
          falarProximo();
        };
        window.speechSynthesis.speak(utter);
      }

      falarProximo();
    }

    function adicionarMensagem(autor, textoPt, fraseEn) {
      var box = document.createElement("div");
      box.className = "wc-msg " + (autor === "user" ? "wc-msg-user" : "wc-msg-bot");
      var p = document.createElement("div");
      p.textContent = textoPt || "";
      box.appendChild(p);
      if (fraseEn) {
        var en = document.createElement("div");
        en.className = "wc-en";
        en.textContent = fraseEn;
        box.appendChild(en);
      }
      msgs.appendChild(box);
      msgs.scrollTop = msgs.scrollHeight;
    }

    function registrarHistorico(role, content) {
      historico.push({ role: role, content: String(content || "") });
      var maxMsgs = MAX_TURNOS * 2;
      if (historico.length > maxMsgs) {
        historico = historico.slice(historico.length - maxMsgs);
      }
    }

    function enviarMensagem(texto) {
      var msg = String(texto || "").trim();
      if (!msg) return;

      var endpoint = obterEndpointChat();
      if (!endpoint) {
        adicionarMensagem("bot", "Endpoint do chat não configurado.");
        return;
      }

      adicionarMensagem("user", msg);
      var historicoEnvio = historico.slice(-MAX_TURNOS * 2);
      registrarHistorico("user", msg);

      input.value = "";
      sendBtn.disabled = true;
      statusEl.textContent = "Pensando... (pode levar alguns segundos)";

      var controller = typeof AbortController === "function" ? new AbortController() : null;
      var timer = setTimeout(function () {
        if (controller) controller.abort();
      }, TIMEOUT_MS);

      fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mensagem: msg, historico: historicoEnvio }),
        signal: controller ? controller.signal : undefined
      })
        .then(function (resp) {
          if (!resp.ok) throw new Error("HTTP " + resp.status);
          return resp.json();
        })
        .then(function (data) {
          var falaPt = (data && (data.fala_pt || data.resposta || data.mensagem)) || "Recebi sua mensagem!";
          var fraseEn = (data && data.frase_en) ? String(data.frase_en) : "";
          var pose = (data && data.pose) ? String(data.pose) : "";
          adicionarMensagem("bot", falaPt, fraseEn);
          registrarHistorico("assistant", fraseEn ? falaPt + " " + fraseEn : falaPt);
          falarResposta(falaPt, fraseEn, pose);
        })
        .catch(function (err) {
          var isAbort = err && err.name === "AbortError";
          var aviso = isAbort
            ? "O servidor demorou para responder. Tente novamente em instantes."
            : "Não foi possível conectar ao Walace agora.";
          adicionarMensagem("bot", aviso);
          statusEl.textContent = "Erro de conexão";
        })
        .finally(function () {
          clearTimeout(timer);
          sendBtn.disabled = false;
        });
    }

    function configurarMicrofone() {
      var SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec) {
        micBtn.disabled = true;
        micBtn.title = "Reconhecimento de voz não suportado neste navegador";
        return;
      }

      micBtn.addEventListener("click", function () {
        if (ouvindo && recognition) {
          try { recognition.stop(); } catch (_) {}
          return;
        }
        pararFala();
        recognition = new SpeechRec();
        recognition.lang = "pt-BR";
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;

        recognition.onstart = function () {
          ouvindo = true;
          micBtn.classList.add("wc-active");
          mouth.classList.add("wc-listening");
          statusEl.textContent = "Ouvindo...";
        };
        recognition.onresult = function (event) {
          var transcript = "";
          if (event.results && event.results[0] && event.results[0][0]) {
            transcript = event.results[0][0].transcript;
          }
          if (transcript) {
            input.value = transcript;
            enviarMensagem(transcript);
          }
        };
        recognition.onerror = function () {
          statusEl.textContent = "Não consegui ouvir. Tente de novo.";
        };
        recognition.onend = function () {
          ouvindo = false;
          micBtn.classList.remove("wc-active");
          mouth.classList.remove("wc-listening");
          if (!falando) statusEl.textContent = "Pronto para conversar";
        };

        try {
          recognition.start();
        } catch (_) {
          ouvindo = false;
          micBtn.classList.remove("wc-active");
          mouth.classList.remove("wc-listening");
        }
      });
    }

    toggle.addEventListener("click", function () {
      panel.classList.toggle("wc-open");
      if (panel.classList.contains("wc-open")) input.focus();
    });
    closeBtn.addEventListener("click", function () {
      panel.classList.remove("wc-open");
    });
    stopBtn.addEventListener("click", pararFala);
    controls.addEventListener("submit", function (e) {
      e.preventDefault();
      enviarMensagem(input.value);
    });

    configurarMicrofone();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", criarUI);
  } else {
    criarUI();
  }
})();
