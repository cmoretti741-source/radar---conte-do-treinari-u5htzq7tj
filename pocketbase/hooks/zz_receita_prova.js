// PROVA TEMPORÁRIA da receita do tipo e do gabarito do provedor (07/12).
//
// Por que existe: a migração semeia e a tela edita, mas isso não prova que o
// BANCO entrega o que o hook espera. Esta rota lê pelo mesmo caminho do
// adaptador e devolve o resolvido — sem chamar IA, sem gerar mídia, sem gastar.
//
// Autorização: TESTE_KEY no corpo, no mesmo padrão das outras rotas de prova.
// Fecha em 410 quando a verificação terminar.
routerAdd('POST', '/backend/v1/teste/receita', (e) => {
  const esperada = String($secrets.get('TESTE_KEY') || '')
  const corpo = e.requestInfo().body || {}
  if (esperada === '' || String(corpo.chave || '') !== esperada) {
    return e.json(401, { ok: false, erro: 'chave invalida' })
  }

  function lerObjeto(valor) {
    if (valor === null || valor === undefined || valor === '') return null
    try {
      const o = JSON.parse(String(valor))
      return o && typeof o === 'object' ? o : null
    } catch (_) {
      return null
    }
  }

  function chave(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
  }

  const saida = { ok: true, tipos: [], gabaritos: [] }

  // ---- 1) Receita por tipo
  let tipos = []
  try {
    tipos = $app.findRecordsByFilter('tipos_criativo', '', 'nome', 50, 0)
  } catch (err) {
    return e.json(500, { ok: false, erro: 'tipos_criativo: ' + String(err) })
  }

  for (let i = 0; i < tipos.length; i++) {
    const t = tipos[i]
    const receita = lerObjeto(t.get('receita'))
    const papeis = String(t.getString('papeis') || '')
      .split(',')
      .map(function (p) {
        return p.trim()
      })
      .filter(function (p) {
        return p !== ''
      })

    const resolvidas = []
    for (let j = 0; j < papeis.length; j++) {
      const papel = papeis[j]
      let valor = ''
      if (receita && receita.instrucao_por_papel) {
        const nomes = Object.keys(receita.instrucao_por_papel)
        for (let k = 0; k < nomes.length; k++) {
          if (chave(nomes[k]) === chave(papel)) {
            const v = receita.instrucao_por_papel[nomes[k]]
            if (typeof v === 'string') valor = v
            else if (v && typeof v === 'object') valor = '[por voz] eu=' + String(v.eu || '')
            break
          }
        }
      }
      resolvidas.push({ papel: papel, instrucao: valor })
    }

    saida.tipos.push({
      nome: t.getString('nome'),
      ativo: t.getBool('ativo'),
      receita_versao: Number(t.get('receita_versao')) || 0,
      tem_receita: !!receita,
      distribuicao: receita ? receita.distribuicao : null,
      proibicoes: receita && receita.proibicoes ? receita.proibicoes.length : 0,
      papeis_resolvidos: resolvidas,
    })
  }

  // ---- 2) Gabarito por provedor × ação
  let acoes = []
  try {
    acoes = $app.findRecordsByFilter('acoes_midia', '', '', 50, 0)
  } catch (_) {
    acoes = []
  }
  const nomeAcao = {}
  for (let i = 0; i < acoes.length; i++) nomeAcao[acoes[i].id] = acoes[i].getString('chave')

  let linhas = []
  try {
    linhas = $app.findRecordsByFilter('provedor_acao', '', '', 50, 0)
  } catch (_) {
    linhas = []
  }

  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i]
    let nomeP = ''
    try {
      nomeP = $app.findRecordById('provedores', l.getString('provedor')).getString('nome')
    } catch (_) {
      nomeP = '(apagado)'
    }
    const req = lerObjeto(l.get('requisicao'))
    saida.gabaritos.push({
      provedor: nomeP,
      acao: nomeAcao[l.getString('acao')] || l.getString('acao'),
      suporta: l.getBool('suporta'),
      modelo_padrao: l.getString('modelo_padrao'),
      tem_gabarito: !!req,
      url: req ? String(req.url || '') : '',
      modo: req ? String(req.modo || '') : '',
      campos: req ? Object.keys(req).length : 0,
      // Prova que nenhuma chave vazou para dentro do gabarito.
      tem_segredo_no_corpo:
        req !== null &&
        JSON.stringify(req).indexOf('xi-api-key": "') >= 0 &&
        JSON.stringify(req).indexOf('{{chave}}') < 0,
    })
  }

  return e.json(200, saida)
})
