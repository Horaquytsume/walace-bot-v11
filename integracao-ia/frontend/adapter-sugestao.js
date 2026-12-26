/* SUGESTÃO, não incluída no HTML e não aplicada ao site. */
/* Carregar após o mapa global AUD e antes dos handlers que chamam WalaceAI. */
const walaceAI = WalaceAI.createWalaceAI(); // Sempre OFF; endpoint não é persistido.
let walaceQuizEpoch = 0;

function walaceQuizNovaEtapa() {
  walaceQuizEpoch++;
  walaceAI.cancelPending(); // Resposta velha não pode falar depois da troca de pergunta.
}

// Chamar somente após o handler atualizar validação/pontuação/feedback offline.
// respostaUsuario é o campo camelCase do PDF; só quatro valores curtos seguem à API.
function walaceQuizComplemento(contexto, acao, palavra) {
  const epoch = walaceQuizEpoch;
  return walaceAI.reagir({
    contexto: contexto,
    acao: acao, // contrato previsto: "acerto" ou "erro"
    palavra: palavra,
    falaPadrao: function offlineJaExecutado() {} // o quiz offline já reagiu uma vez
  }).then(function (resposta) {
    if (!resposta || epoch !== walaceQuizEpoch) return null;
    // talk() usa textContent. Não montar HTML com fala do endpoint.
    talk(resposta.fala_pt);
    // Mapear só para a API visual que o app vigente realmente tem.
    if (resposta.pose === "happy") mood("happy");
    else if (resposta.pose === "oops") mood("oops");
    else if (resposta.pose === "think") mood("think");
    else if (resposta.pose === "wave") mood("", true); // efeito wave temporário do app
    else if (resposta.pose === "idle") mood("");
    // Somente pronunciar um clip já existente e validado no catálogo local AUD.
    // Se não houver clip aprovado, manter a pronúncia/fallback offline já executada pelo quiz;
    // nunca passar texto arbitrário do Worker para TTS nem carregar áudio remoto.
    if (resposta.tem_audio_offline && resposta.audio_key && Object.prototype.hasOwnProperty.call(AUD, resposta.audio_key)) {
      say(resposta.audio_key);
    }
    return resposta;
  });
}

/* MAPA VERIFICADO NO HTML VIGENTE EM MEMÓRIA:
 * index.html do repositório (confira a versão atual antes de integrar) (título interno: Walace Bot v10).
 * - start(i), ~2427: prepara LESSONS; passos k:"l" (ensino), k:"q" (palavra→figura), k:"r" (figura→palavra).
 * - show(), ~2472: chama EX[s.k] ou quiz(s.w, s.k==="r"); bom ponto para walaceQuizNovaEtapa().
 * - quiz(w,rev), ~2580: escolhas; bs[b.onclick] ~2606 guarda escolha em o e a ficha correta em w.
 *   Feedback/correção está em win() ~2593: good() em acerto, oops() em revelação; erro inicial em ~2612.
 * - EX.c, ~2673: alternativas de cartela; bs[b.onclick] ~2688 guarda value=s.o[...], win() tem good/oops.
 * - EX.w, ~2698: texto digitado; check() ~2718 guarda inp.value e ok() executa feedback.
 * - EX.b, ~2731: montar frase; #bK.onclick ~2768 compara attempt com target, good/oops em ~2773/2780.
 * - startDeckQuiz(), ~2845: monta steps de quiz com k:"c".
 * Os números são linhas aproximadas deste snapshot; confirmar após futuras edições.
 * Não chamar na fase k:"l" nem gravar a resposta do aluno. Use ação "acerto"/"erro",
 * palavra e tentativa escolhida/limitada, nunca o HTML/questão inteira.
 * Aplicação futura: alterar apenas o feedback opcional após a validação e atualizar o epoch
 * no início de show(); não mudar pontuação, tentativas, revelação ou avanço. say() usa fila de
 * cues do quiz; chamada fora de ordem ainda pode gerar fala atrasada, então mantenha o guard de epoch.
 */
