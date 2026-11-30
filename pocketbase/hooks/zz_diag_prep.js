// ROTAS FECHADAS — testes de 29/11 concluídos.
// Sobrescrever (não apagar) porque o deploy exige o arquivo no pod.
routerAdd('POST', '/backend/v1/diag/prep', (e) => {
  return e.json(410, { ok: false, mensagem: 'Rota encerrada.' })
})
