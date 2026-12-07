// PROVA TEMPORÁRIA — receita do tipo e gabarito do provedor (07/12).
// SERÁ APAGADA na mesma sessão. Devolve só contagem, nome de tipo e qual
// campo está preenchido: nenhuma chave, token ou segredo.
routerAdd('GET', '/backend/v1/teste/receita_prova', (e) => {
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

  let tipos = []
  try {
    tipos = $app.findRecordsByFilter('tipos_criativo', '', 'nome', 50, 0)
  } catch (err) {
    return e.json(500, { ok: false, erro: 'tipos: ' + String(err) })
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

    let resolvidos = 0
    let exemplo = ''
    for (let j = 0; j < papeis.length; j++) {
      let valor = ''
      if (receita && receita.instrucao_por_papel) {
        const nomes = Object.keys(receita.instrucao_por_papel)
        for (let k = 0; k < nomes.length; k++) {
          if (chave(nomes[k]) === chave(papeis[j])) {
            const v = receita.instrucao_por_papel[nomes[k]]
            if (typeof v === 'string') valor = v
            else if (v && typeof v === 'object') valor = String(v.eu || '')
            break
          }
        }
      }
      if (valor !== '') {
        resolvidos++
        if (exemplo === '') exemplo = papeis[j] + ': ' + valor.substring(0, 60)
      }
    }

    saida.tipos.push({
      nome: t.getString('nome'),
      receita_versao: Number(t.get('receita_versao')) || 0,
      tem_receita: !!receita,
      tem_instrucao: !!(receita && receita.instrucao_por_papel),
      papeis: papeis.length,
      resolvidos: resolvidos,
      teto_peca: receita && receita.distribuicao ? receita.distribuicao.max_palavras_peca : null,
      teto_tela: receita && receita.distribuicao ? receita.distribuicao.max_palavras_tela : null,
      proibicoes: receita && receita.proibicoes ? receita.proibicoes.length : 0,
      exemplo: exemplo,
    })
  }

  let acoes = []
  try {
    acoes = $app.findRecordsByFilter('acoes_midia', '', '', 50, 0)
  } catch (_) {}
  const nomeAcao = {}
  for (let i = 0; i < acoes.length; i++) nomeAcao[acoes[i].id] = acoes[i].getString('chave')

  let linhas = []
  try {
    linhas = $app.findRecordsByFilter('provedor_acao', '', '', 50, 0)
  } catch (_) {}

  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i]
    let nomeP = ''
    try {
      nomeP = $app.findRecordById('provedores', l.getString('provedor')).getString('nome')
    } catch (_) {
      nomeP = '(apagado)'
    }
    const req = lerObjeto(l.get('requisicao'))
    let bruto = ''
    if (req) {
      try {
        bruto = JSON.stringify(req)
      } catch (_) {
        bruto = ''
      }
    }
    saida.gabaritos.push({
      provedor: nomeP,
      acao: nomeAcao[l.getString('acao')] || '?',
      suporta: l.getBool('suporta'),
      tem_gabarito: !!req,
      modo: req ? String(req.modo || '') : '',
      url_tem_https: req ? String(req.url || '').indexOf('https://') === 0 : false,
      usa_marcador_chave: bruto.indexOf('{{chave}}') >= 0 || bruto.indexOf('{{key_id}}') >= 0,
      campos: req ? Object.keys(req).length : 0,
    })
  }

  return e.json(200, saida)
})
