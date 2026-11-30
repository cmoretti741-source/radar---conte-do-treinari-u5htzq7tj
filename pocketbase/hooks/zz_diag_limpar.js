// ROTA FECHADA — limpeza dos rascunhos de teste concluída em 29/11.
// Foram apagados 12 rascunhos; restaram 16 aprovados e 18 descartados.
// Sobrescrever (não apagar) porque o deploy exige o arquivo no pod.
routerAdd('POST', '/backend/v1/diag/limpar', (e) => {
  return e.json(410, { ok: false, mensagem: 'Rota de limpeza encerrada.' })
})
