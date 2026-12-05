// Rota encerrada (410) — o teste da M2 passou a ser feito com usuário criado
// por migration. Mantido no arquivo, e não apagado, porque apagar hook deixa a
// rota registrada no pod com erro de arquivo ausente.
routerAdd('POST', '/backend/v1/m2/teste', (e) => {
  return e.json(410, { ok: false, mensagem: 'Rota encerrada.' })
})
