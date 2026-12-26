# WalaceAI frontend (desligado por padrão)

- O app continua offline-first. A validação, pontuação e fala/pronúncia existentes do quiz permanecem locais e autoritativas.
- Não há painel, botão, campo de URL nem outra UI de ativação para crianças. A configuração `walace-ai.config.js` vem com `enabled: false` e endpoint vazio; somente uma alteração explícita de configuração de desenvolvedor poderia habilitar chamadas.
- **Não existe autenticação de responsável neste frontend.** A configuração de desenvolvedor não comprova identidade, consentimento ou idade e não restringe quem pode editar/entregar o JavaScript. Não habilite para uso infantil até haver controles externos reais e revisão de privacidade.
- Com a configuração padrão não há chamadas de rede. Nunca inclua chaves ou segredos no frontend. O contrato envia somente `contexto`, `acao` e `palavra`; a resposta do aluno não é incluída. `/api/fala/` é normalizado para `/api/fala`.
- Cancelar ou navegar aborta o `fetch` via `AbortController` quando suportado e descarta respostas antigas. Isso não garante economia: se o Worker já recebeu/processou a chamada, o abort do cliente não a desfaz nem garante que o provedor deixou de consumir recursos.
- Pronúncia: o quiz segue usando seu `say()` atual: tenta o MP3 local em `AUD` quando aplicável; caso contrário usa a voz do navegador, e em falha tenta o som suave/beep existente. A integração não acrescenta áudio, URL de mídia ou fala de resposta do aluno. Respostas de fala da IA não substituem o fluxo local.
- Testes sem rede: `node --test integracao-ia/frontend/walace-ai.test.cjs` (OFF por padrão, payload, validação, cancelamento/timeout, navegação e áudio local autorizado).
