// Diagnostico: a funcao casarTermo, com o codigo ATUAL, contra titulos reais.
routerAdd('POST', '/backend/v1/t/atual', (e) => {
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
    let saida = ''
    const baixo = String(s).toLowerCase()
    for (let i = 0; i < baixo.length; i++) {
      const c = baixo.charAt(i)
      saida += mapa[c] !== undefined ? mapa[c] : c
    }
    return saida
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
    const extra = ABREV[p]
    if (extra) for (let i = 0; i < extra.length; i++) v.push(String(extra[i]))
    return v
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
    if (/[0-9]/.test(palavra)) {
      const cp = palavra.replace(/[^a-z0-9]/g, '')
      if (cp && tc.indexOf(cp) >= 0) return true
    }
    return false
  }

  function compactar(s) {
    return semAcento(s).replace(/[^a-z0-9]/g, '')
  }

  function casarTermo(titulo, resumo, listaTermos) {
    const t = semAcento(titulo)
    const r = semAcento(resumo)
    const tc = compactar(titulo)
    const rc = compactar(resumo)

    for (let i = 0; i < listaTermos.length; i++) {
      const partes = semAcento(listaTermos[i].nome)
        .split(/\s+/)
        .filter(function (p) {
          return (
            p.length > 0 &&
            ['dos', 'das', 'com', 'para', 'por', 'uma', 'de', 'do', 'da', 'e', 'em'].indexOf(p) < 0
          )
        })
      if (partes.length === 0) continue

      let casadas = 0
      const COMUNS = ['aco', 'preco', 'frete', 'piso', 'alto', 'baixo', 'novo', 'maior']
      let ancoras = 0

      for (let p = 0; p < partes.length; p++) {
        const ps = String(partes[p])
        const raizP = ps.length > 5 ? ps.substring(0, 5) : ps
        const noT = achaPalavra(t, tc, ps)
        const noR = achaPalavra(r, rc, ps)
        if (noT || noR) casadas++
        if (COMUNS.indexOf(raizP) >= 0) continue
        if (noT) ancoras++
      }

      if (partes.length === 1) {
        if (ancoras === 0) continue
      } else {
        if (casadas < 2) continue
        if (ancoras === 0 && casadas < partes.length) continue
      }
      return listaTermos[i]
    }
    return null
  }

  const termos = $app.findRecordsByFilter('termos', 'ativo = true', 'prioridade', 0, 0)
  const listaTermos = []
  for (let i = 0; i < termos.length; i++) listaTermos.push({ nome: termos[i].getString('nome') })

  const testes = [
    'Palmeiras enfrentará o Boca Juniors na disputa da Recopa',
    'Governo estuda ampliar Pé-de-Meia para alunos do EJA',
    'Aço importado amplia pressão sobre a indústria',
    'Empresa adota escala 5x2 na produção',
    'Escala 5 x 2 reduz absenteísmo na fábrica',
    'Piso do frete rodoviário sobe 16%',
  ]
  const saida = []
  for (let k = 0; k < testes.length; k++) {
    const q = casarTermo(testes[k], '', listaTermos)
    saida.push({ titulo: testes[k], casou: q ? q.nome : null })
  }
  return e.json(200, {
    termos: listaTermos.map(function (x) {
      return x.nome
    }),
    testes: saida,
  })
})
