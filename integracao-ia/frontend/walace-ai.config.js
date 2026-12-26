if (window.WalaceAI) { window.WalaceAI.configure({ enabled: true, endpoint: "https://walace-bot-2-0-definitivo.onrender.com/api/fala" }); }
(function () {
  var src = "integracao-ia/frontend/walace-chat.js";
  if (document.querySelector('script[src="' + src + '"]')) return;
  var script = document.createElement("script");
  script.src = src;
  script.defer = true;
  (document.head || document.body).appendChild(script);
})();
