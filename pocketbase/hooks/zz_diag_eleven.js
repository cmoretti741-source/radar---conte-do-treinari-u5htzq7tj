// ROTA FECHADA — verificação do provedor ElevenLabs concluída em 29/11.
// Sobrescrever (não apagar) porque o deploy exige o arquivo no pod.
routerAdd('POST', '/backend/v1/diag/eleven', (e) => {
  return e.json(410, { ok: false, mensagem: 'Rota de diagnóstico encerrada.' })
})
