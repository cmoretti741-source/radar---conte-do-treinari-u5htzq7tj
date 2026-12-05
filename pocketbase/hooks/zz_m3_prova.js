// Rota encerrada (410) — a prova da M3 já cumpriu o papel. Não apagar o
// arquivo: apagar hook deixa a rota registrada no pod com erro de arquivo.
routerAdd('POST', '/backend/v1/m3/prova', (e) => {
  return e.json(410, { ok: false, mensagem: 'Rota encerrada.' })
})
