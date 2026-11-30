// ROTA FECHADA — não foi usada. Diagnóstico resolvido pelo erro do próprio app
// ("Connectors are not enabled for this app."), que é configuração de
// plataforma, não código.
routerAdd('POST', '/backend/v1/diag/token', (e) => {
  return e.json(410, { ok: false, mensagem: 'Rota encerrada.' })
})
