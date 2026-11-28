// Encerrada em 28/11/2026. Nao define senha, nao le nada, nao grava nada.
// Existe apenas para responder 410 caso algum cliente antigo chame o caminho.
routerAdd('POST', '/backend/v1/acesso/definir-senha-inicial', (e) => {
  return e.json(410, { ok: false, mensagem: 'Rota encerrada.' })
})
