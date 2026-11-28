// Diagnostico: replica EXATA da regra + conta o funil por etapa.
routerAdd('POST', '/backend/v1/t/funil', (e) => {
  function semAcento(s) {
    const mapa = {
      á: 'a',
      à: 'a',
      ã: 'a',
      â: 'a',
      ä: 'a',
      é: 'e',
      è: 'e',
      ê: 'e',
      ë: 'e',
      í: 'i',
      ì: 'i',
      î: 'i',
      ï: 'i',
      ó: 'o',
      ò: 'o',
      õ: 'o',
      ô: 'o',
      ö: 'o',
      ú: 'u',
      ù: 'u',
      û: 'u',
      ü: 'u',
      ç: 'c',
      ñ: 'n',
    }
    let s2 = ''
    const baixo = String(s).toLowerCase()
    for (let i = 0; i < baixo.length; i++) {
      const c = baixo.charAt(i)
      s2 += mapa[c] !== undefined ? mapa[c] : c
    }
    return s2
  }
  const ABREV = {
    ia: ['inteligencia artificial'],
    ti: ['tecnologia da informacao'],
    pcp: ['planejamento e controle da producao'],
    kpi: ['indicador', 'indicadores'],
    sku: ['item', 'itens'],
    mrp: ['planejamento de materiais'],
    oee: ['eficiencia global dos equipamentos'],
    lgpd: ['lei geral de protecao de dados'],
    antt: ['agencia nacional de transportes terrestres'],
  }

  function variantesDaPalavra(bruto) {
    const p = String(bruto)
    const v = [p]
    if (p.length > 4 && p.indexOf('oes', p.length - 3) >= 0)
      v.push(p.substring(0, p.length - 3) + 'ao')
    else if (p.length > 4 && p.indexOf('es', p.length - 2) >= 0)
      v.push(p.substring(0, p.length - 2))
    else if (p.length > 3 && p.charAt(p.length - 1) === 's') v.push(p.substring(0, p.length - 1))
    const ex = ABREV[p]
    if (ex) for (let i = 0; i < ex.length; i++) v.push(String(ex[i]))
    return v
  }
  function compactar(s) {
    return semAcento(s).replace(/[^a-z0-9]/g, '')
  }
  function achaPalavra(texto, tc, bruto) {
    const palavra = String(bruto)
    const alvos = variantesDaPalavra(palavra)
    for (let i = 0; i < alvos.length; i++) {
      const v = String(alvos[i])
      if (v.length <= 2) {
        if (new RegExp('\\b' + v + '\\b').test(texto)) return true
      } else {
        const raiz = v.length > 6 ? v.substring(0, 5) : v
        if (new RegExp('\\b' + raiz).test(texto)) return true
      }
    }
    if (/[0-9]/.test(palavra) && /[a-z]/.test(palavra)) {
      const cp = palavra.replace(/[^a-z0-9]/g, '')
      if (cp.length >= 2 && tc.indexOf(cp) >= 0) return true
    }
    return false
  }
  function casarTermo(titulo, resumo, lista) {
    const t = semAcento(titulo),
      r = semAcento(resumo)
    const tc = compactar(titulo),
      rc = compactar(resumo)
    const trace = []
    for (let i = 0; i < lista.length; i++) {
      const partes = semAcento(lista[i].nome)
        .split(/\s+/)
        .filter(function (p) {
          return (
            p.length > 0 &&
            ['dos', 'das', 'com', 'para', 'por', 'uma', 'de', 'do', 'da', 'e', 'em'].indexOf(p) < 0
          )
        })
      if (partes.length === 0) continue
      const COMUNS = ['aco', 'preco', 'plano', 'frete', 'piso', 'alto', 'baixo', 'novo', 'maior']
      let casadas = 0,
        ancoras = 0,
        ancoraveis = 0
      for (let p = 0; p < partes.length; p++) {
        const ps = String(partes[p])
        const raizP = ps.length > 5 ? ps.substring(0, 5) : ps
        if (!/[a-z]/.test(ps)) continue
        const noT = achaPalavra(t, tc, ps)
        const noR = achaPalavra(r, rc, ps)
        if (noT || noR) casadas++
        if (COMUNS.indexOf(raizP) < 0) ancoraveis++
        if (noT) ancoras++
      }
      const minimoTotal = partes.length === 1 ? 1 : Math.ceil(partes.length / 2)
      const okCasadas = casadas >= minimoTotal
      const okAncora = !(ancoraveis > 0 && ancoras === 0)
      trace.push({
        termo: lista[i].nome,
        partes: partes,
        casadas: casadas,
        minimo: minimoTotal,
        ancoras: ancoras,
        ancoraveis: ancoraveis,
        okCasadas: okCasadas,
        okAncora: okAncora,
      })
      if (okCasadas && okAncora) return { alvo: lista[i], trace: trace }
    }
    return { alvo: null, trace: trace }
  }

  const termos = $app.findRecordsByFilter('termos', 'ativo = true', 'prioridade', 0, 0)
  const lista = []
  for (let i = 0; i < termos.length; i++) lista.push({ nome: termos[i].getString('nome') })

  const r = casarTermo('Aço importado amplia pressão sobre a indústria', '', lista)
  return e.json(200, {
    termos: lista.map(function (x) {
      return x.nome
    }),
    alvo: r.alvo ? r.alvo.nome : null,
    trace: r.trace,
  })
})
