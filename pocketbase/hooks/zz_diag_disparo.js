// ROTA FECHADA — prova do disparo concluída em 29/11.
// O motor rodou: 4 notícias, 12 variantes, 7 fontes sem erro.
// Sobrescrever (não apagar) porque o deploy exige o arquivo no pod.
routerAdd('POST', '/backend/v1/diag/disparo', (e) => {
  return e.json(410, { ok: false, mensagem: 'Rota de diagnóstico encerrada.' })
})
