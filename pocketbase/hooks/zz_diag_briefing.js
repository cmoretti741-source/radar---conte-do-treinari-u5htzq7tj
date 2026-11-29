// Diagnostico temporario: qual e o tipo real do campo JSON no JSVM.
routerAdd('GET', '/backend/v1/diag/briefing_tipo', (e) => {
  if (!(e.auth && e.auth.id)) return e.unauthorizedError('Precisa estar autenticado.')
  const todos = $app.findRecordsByFilter('variantes', '', '', 5, 0)
  const saida = []
  for (let i = 0; i < todos.length; i++) {
    const r = todos[i]
    const antigo = r.get('briefing_carrossel')
    const novo = r.get('briefing')
    let amostra = ''
    try {
      amostra = JSON.stringify(antigo).substring(0, 120)
    } catch (_) {
      amostra = 'nao serializavel'
    }
    saida.push({
      id: r.id,
      formato: r.getString('formato'),
      tipoAntigo: typeof antigo,
      tipoNovo: typeof novo,
      ehNulo: antigo === null,
      temLaminas:
        antigo && typeof antigo === 'object'
          ? !!(antigo.laminas || (antigo.laminas && antigo.laminas.length))
          : false,
      chaves: antigo && typeof antigo === 'object' ? Object.keys(antigo).join(',') : '',
      amostra: amostra,
    })
  }
  return e.json(200, {
    itens: saida,
    getString:
      todos.length > 0 ? String(todos[0].getString('briefing_carrossel')).substring(0, 80) : '',
  })
})
