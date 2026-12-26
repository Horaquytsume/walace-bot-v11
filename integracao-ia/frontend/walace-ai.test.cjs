const test = require('node:test');
const assert = require('node:assert/strict');
const { createWalaceAI } = require('./walace-ai.js');

const ENDPOINT = 'https://proxy.example.test/api/fala';
const OK = { fala_pt: 'Boa tentativa!', frase_en: 'Hello', pose: 'happy', audio_key: 'hello', tem_audio_offline: true };
function reply(body, ok = true) { return { ok, json: async () => body }; }
function storageMock() {
  const map = new Map();
  return {
    getItem: k => map.has(k) ? map.get(k) : null,
    setItem: (k, v) => map.set(k, v),
    removeItem: k => map.delete(k),
    dump: () => Object.fromEntries(map)
  };
}

 test('OFF por padrão: nenhum fetch; fallback offline roda', async () => {
  let calls = 0, fallback = 0;
  const ai = createWalaceAI({ fetch: async () => { calls++; return reply(OK); }, getAudioMap: () => ({ hello: 'mp3' }) });
  assert.equal(ai.getConfig().enabled, false);
  assert.equal(await ai.gerarFala('quiz', 'responder', 'cat', 'gato'), null);
  assert.equal(await ai.reagir('quiz', 'responder', 'cat', 'gato', () => fallback++), null);
  assert.equal(calls, 0);
  assert.equal(fallback, 1);
});

test('aceita somente proxy HTTPS /api/fala e reabre sempre OFF', async () => {
  const storage = storageMock();
  const ai = createWalaceAI({ storage, fetch: async () => reply(OK), getAudioMap: () => ({ hello: 'mp3' }) });
  assert.throws(() => ai.activate('http://proxy.example.test/api/fala'), /HTTPS/);
  assert.throws(() => ai.activate('https://proxy.example.test/other'), /HTTPS/);
  ai.activate(ENDPOINT);
  assert.deepEqual(storage.dump(), { 'walaceAI.config.v1': JSON.stringify({ endpoint: ENDPOINT }) });
  const reloaded = createWalaceAI({ storage, fetch: async () => reply(OK), getAudioMap: () => ({ hello: 'mp3' }) });
  assert.equal(reloaded.getConfig().enabled, false);
  assert.equal(await reloaded.gerarFala('quiz', 'responder', 'cat', 'cat'), null);
});

test('erro de rede devolve null', async () => {
  const ai = createWalaceAI({ fetch: async () => { throw new Error('offline'); } });
  ai.activate(ENDPOINT);
  assert.equal(await ai.gerarFala('quiz', 'responder', 'cat', 'cat'), null);
});

test('timeout encerra com null e chama fallback de reagir', async () => {
  let fallback = 0;
  const ai = createWalaceAI({ timeoutMs: 50, fetch: () => new Promise(() => {}) });
  ai.activate(ENDPOINT);
  assert.equal(await ai.reagir({ acao: 'erro', palavra: 'cat', respostaUsuario: 'dog', falaPadrao: () => fallback++ }), null);
  assert.equal(fallback, 1);
});

test('resposta inválida rejeitada; somente as cinco poses do guia aceitas', async () => {
  const invalid = createWalaceAI({ fetch: async () => reply({ ...OK, fala_pt: 17 }) });
  invalid.activate(ENDPOINT);
  assert.equal(await invalid.gerarFala('quiz', 'responder', 'cat', 'cat'), null);

  for (const pose of ['idle', 'happy', 'think', 'oops', 'wave']) {
    const ai = createWalaceAI({ fetch: async () => reply({ ...OK, pose }), getAudioMap: () => ({ hello: 'mp3' }) });
    ai.activate(ENDPOINT);
    assert.equal((await ai.gerarFala('quiz', 'responder', 'cat', 'cat')).pose, pose);
  }
  for (const pose of ['thinking', 'celebrate', 'sad', 'talk', 'talkc', 'hack']) {
    const ai = createWalaceAI({ fetch: async () => reply({ ...OK, pose }) });
    ai.activate(ENDPOINT);
    assert.equal(await ai.gerarFala('quiz', 'responder', 'cat', 'cat'), null);
  }
});

test('audio_key só sobrevive se existe no AUD; áudio não autorizado é removido', async () => {
  const ai = createWalaceAI({ fetch: async () => reply(OK), getAudioMap: () => ({ hello: 'offline-bytes' }) });
  ai.activate(ENDPOINT);
  const authorized = await ai.gerarFala('quiz', 'responder', 'cat', 'cat');
  assert.equal(authorized.audio_key, 'hello');
  assert.equal(authorized.tem_audio_offline, true);

  const aiBad = createWalaceAI({ fetch: async () => reply({ ...OK, audio_key: 'not-in-AUD' }), getAudioMap: () => ({ hello: 'offline-bytes' }) });
  aiBad.activate(ENDPOINT);
  const unauthorized = await aiBad.gerarFala('quiz', 'responder', 'cat', 'cat');
  assert.equal(unauthorized.audio_key, null);
  assert.equal(unauthorized.tem_audio_offline, false);
});

test('payload só leva os quatro campos do contrato, com limites e sem credenciais', async () => {
  let captured;
  const ai = createWalaceAI({ fetch: async (url, init) => { captured = { url, init }; return reply(OK); }, getAudioMap: () => ({ hello: 'mp3' }) });
  ai.activate(ENDPOINT);
  await ai.gerarFala('x'.repeat(500), 'a'.repeat(99), 'w'.repeat(200), 'r'.repeat(500));
  const body = JSON.parse(captured.init.body);
  assert.deepEqual(Object.keys(body), ['contexto', 'acao', 'palavra', 'resposta_usuario']);
  assert.deepEqual(Object.fromEntries(Object.entries(body).map(([k,v]) => [k,v.length])), {
    contexto: 120, acao: 48, palavra: 96, resposta_usuario: 120
  });
  assert.equal(captured.url, ENDPOINT);
  assert.equal(captured.init.credentials, 'omit');
  assert.equal(captured.init.referrerPolicy, 'no-referrer');
  assert.equal(captured.init.cache, 'no-store');
});

test('cancelPending descarta resposta antiga em concorrência/navegação', async () => {
  let resolveFetch;
  const ai = createWalaceAI({ fetch: () => new Promise(resolve => { resolveFetch = resolve; }), getAudioMap: () => ({ hello: 'mp3' }) });
  ai.activate(ENDPOINT);
  const pending = ai.gerarFala('quiz', 'responder', 'cat', 'cat');
  ai.cancelPending();
  resolveFetch(reply(OK));
  assert.equal(await pending, null);
});

test('PDF camelCase via reagir gera POST snake_case, ativa proxy e não chama fallback no sucesso', async () => {
  let captured, fallback = 0;
  const ai = createWalaceAI({
    fetch: async (url, init) => { captured = { url, init }; return reply({ ...OK, frase_en: 'Good morning', pose: 'wave', audio_key: 'good morning' }); },
    getAudioMap: () => ({ 'good morning': 'offline-mp3' })
  });
  const config = ai.activate(ENDPOINT);
  assert.equal(config.enabled, true);
  const result = await ai.reagir({ contexto: 'Cumprimentos', acao: 'acerto', palavra: 'Good morning', respostaUsuario: 'Bom dia', falaPadrao: () => fallback++ });
  assert.equal(captured.url, ENDPOINT);
  assert.deepEqual(JSON.parse(captured.init.body), {
    contexto: 'Cumprimentos', acao: 'acerto', palavra: 'Good morning', resposta_usuario: 'Bom dia'
  });
  assert.equal(result.pose, 'wave');
  assert.equal(result.audio_key, 'good morning');
  assert.equal(result.tem_audio_offline, true);
  assert.equal(fallback, 0);
});

test('falaPadrao texto usa talk/say injetados apenas quando OFF ou sem resposta', async () => {
  const calls = [];
  const ai = createWalaceAI({ fetch: async () => { throw new Error('offline'); }, talk: text => calls.push(['talk', text]), say: text => calls.push(['say', text]) });
  assert.equal(await ai.reagir({ acao: 'erro', palavra: 'cat', respostaUsuario: 'dog', falaPadrao: 'Vamos tentar de novo.' }), null);
  assert.deepEqual(calls, [['talk', 'Vamos tentar de novo.'], ['say', 'Vamos tentar de novo.']]);
});

test('audio_key valida contra catálogo extraído do HTML (406 entradas)', async () => {
  const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
  const dir = path.join(__dirname, '../backend');
  const encoded = fs.readdirSync(dir).filter(x => /^conhecimento\.part\d+\.txt$/.test(x)).sort().map(x => fs.readFileSync(path.join(dir,x),'ascii')).join('');
  const catalogue = JSON.parse(zlib.gunzipSync(Buffer.from(encoded,'base64')).toString('utf8'));
  const aud = Object.fromEntries(catalogue.audios_offline.map(key => [key, true]));
  assert.equal(Object.keys(aud).length, 406);
  const previous = globalThis.AUD;
  globalThis.AUD = aud;
  try {
    const ai = createWalaceAI({ fetch: async () => reply({ ...OK, audio_key: 'good morning', frase_en: 'Good morning' }) });
    ai.activate(ENDPOINT);
    const permitted = await ai.gerarFala('Cumprimentos', 'acerto', 'Good morning', 'Bom dia');
    assert.equal(permitted.audio_key, 'good morning');
    const bad = createWalaceAI({ fetch: async () => reply({ ...OK, audio_key: 'not-aud-entry' }) });
    bad.activate(ENDPOINT);
    const rejected = await bad.gerarFala('Cumprimentos', 'erro', 'Good morning', 'x');
    assert.equal(rejected.audio_key, null);
    assert.equal(rejected.tem_audio_offline, false);
  } finally {
    if (previous === undefined) delete globalThis.AUD;
    else globalThis.AUD = previous;
  }
});

test('não usa áudio local que não corresponda à frase', async () => {
  const ai = createWalaceAI({ fetch: async () => reply({ ...OK, frase_en: 'Good morning', audio_key: 'hello' }), getAudioMap: () => ({ hello:'mp3' }) });
  ai.activate(ENDPOINT);
  const r = await ai.gerarFala('Cumprimentos', 'erro', 'Good morning', 'Bom dia');
  assert.equal(r.audio_key, null);
  assert.equal(r.tem_audio_offline, false);
});
