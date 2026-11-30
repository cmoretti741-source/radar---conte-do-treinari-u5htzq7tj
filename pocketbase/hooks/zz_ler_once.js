// ROTA FECHADA — leitura concluída em 30/11.
// Sobrescrever (não apagar) porque o deploy exige o arquivo no pod.
routerAdd('POST', '/backend/v1/ler/once', (e) => {
  return e.json(410, { ok: false, mensagem: 'Rota de leitura encerrada.' })
})
