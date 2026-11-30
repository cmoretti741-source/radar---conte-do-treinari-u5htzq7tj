// ROTA FECHADA — prova do dia com dois posts concluída em 30/11.
// Resultado: post 1 (08:30) carrossel/prova e post 2 (18:00) artigo/autoridade,
// cada um aplicado aos quatro canais. Antes, os dois saíam carrossel/prova.
routerAdd('POST', '/backend/v1/diag/dois_posts', (e) => {
  return e.json(410, { ok: false, mensagem: 'Rota de prova encerrada.' })
})
