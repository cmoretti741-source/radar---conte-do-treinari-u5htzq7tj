// ROTA FECHADA — prova do calendário concluída em 30/11.
// Resultado: dia de hoje = segunda, 1 linha ativa (carrossel · prova),
// motor recebeu formato e pilar do calendário e respondeu 200.
// Sobrescrever (não apagar) porque o deploy exige o arquivo no pod.
routerAdd('POST', '/backend/v1/diag/prova_calendario', (e) => {
  return e.json(410, { ok: false, mensagem: 'Rota de prova encerrada.' })
})
