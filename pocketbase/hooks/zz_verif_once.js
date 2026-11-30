// ROTA FECHADA — verificação concluída em 29/11.
//
// O arquivo fica no lugar (em vez de apagado) porque o deploy de hooks exige
// que o arquivo exista no pod enquanto o manifesto o lista; apagar gerava
// "file not found on pod". A rota responde 410 e não faz nada.
routerAdd('POST', '/backend/v1/verif/once', (e) => {
  return e.json(410, { ok: false, mensagem: 'Rota de verificação encerrada.' })
})
