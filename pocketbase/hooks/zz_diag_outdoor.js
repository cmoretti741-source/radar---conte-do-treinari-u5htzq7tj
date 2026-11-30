// ROTA FECHADA — leitura da montagem do outdoor concluída em 29/11.
routerAdd('POST', '/backend/v1/diag/outdoor', (e) => {
  return e.json(410, { ok: false, mensagem: 'Rota encerrada.' })
})
