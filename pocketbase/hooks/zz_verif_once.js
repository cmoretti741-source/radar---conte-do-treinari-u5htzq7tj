// ROTA TEMPORÁRIA DE VERIFICAÇÃO — apagar depois do teste.
// Protegida por segredo de uso único; confere o seed e a matriz.
routerAdd('POST', '/backend/v1/verif/once', (e) => {
  const esperado = $secrets.get('VERIF_ONCE') || ''
  const body = e.requestInfo().body || {}
  if (esperado === '' || String(body.k || '') !== esperado) {
    return e.forbiddenError('Fechada.')
  }

  const acoes = $app.findRecordsByFilter('acoes_midia', '', 'ordem', 0, 0)
  const tipos = $app.findRecordsByFilter('tipos_criativo', '', '', 0, 0)
  const provs = $app.findRecordsByFilter('provedores', '', '', 0, 0)

  const listaAcoes = []
  for (let i = 0; i < acoes.length; i++) {
    listaAcoes.push({
      chave: acoes[i].getString('chave'),
      nome: acoes[i].getString('nome'),
      ativo: acoes[i].getBool('ativo'),
    })
  }

  const listaTipos = []
  for (let i = 0; i < tipos.length; i++) {
    let mapa = {}
    try {
      mapa = JSON.parse(String(tipos[i].get('midia_por_papel'))) || {}
    } catch (_) {
      mapa = {}
    }
    const comMidia = Object.keys(mapa).filter(function (k) {
      return String(mapa[k] || '') !== ''
    })
    listaTipos.push({
      nome: tipos[i].getString('nome'),
      papeis: tipos[i].getString('papeis'),
      mapa_chaves: Object.keys(mapa),
      com_midia: comMidia,
    })
  }

  return e.json(200, {
    acoes: listaAcoes,
    total_acoes: acoes.length,
    provedores: provs.length,
    tipos: listaTipos,
  })
})
