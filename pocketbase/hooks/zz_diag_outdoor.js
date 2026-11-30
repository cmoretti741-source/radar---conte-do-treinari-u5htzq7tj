// Rota de leitura única: devolve a montagem e a skill do tipo outdoor,
// para eu montar a peça pelas regras do próprio sistema em vez de inventar.
routerAdd('POST', '/backend/v1/diag/outdoor', (e) => {
  const esperado = $secrets.get('DIAG_ONCE')
  const recebido = String(e.request.header.get('X-Diag') || '')
  if (!esperado || recebido !== esperado) return e.notFoundError('Rota não encontrada.')

  const r = $app.findRecordsByFilter('tipos_criativo', "nome = 'outdoor com voz'", '', 1, 0)
  if (r.length === 0) return e.json(404, { erro: 'tipo nao encontrado' })
  const t = r[0]
  return e.json(200, {
    nome: t.getString('nome'),
    saida: t.getString('saida'),
    papeis: t.getString('papeis'),
    papeis_com_imagem: t.getString('papeis_com_imagem'),
    montagem: t.getString('montagem'),
    instrucao_montagem: t.getString('instrucao_montagem'),
    skill: String(t.getString('skill') || '').substring(0, 3000),
  })
})
