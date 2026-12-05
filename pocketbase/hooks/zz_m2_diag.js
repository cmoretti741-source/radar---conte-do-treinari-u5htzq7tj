// Rota encerrada (410) — o diagnóstico já cumpriu o papel e não pode ficar
// aberta: ela lê configuração de cliente sem autenticação.
routerAdd('POST', '/backend/v1/m2/diag', (e) => {
  return e.json(410, { ok: false, mensagem: 'Rota encerrada.' })
})
