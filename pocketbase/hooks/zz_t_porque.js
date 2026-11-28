// Diagnostico: quais termos casaram e em que titulo?
routerAdd('POST', '/backend/v1/t/porque', (e) => {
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
    ia: ['inteligencia artificial', 'inteligenciaartificial'],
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

  function compactar(s) {
    return semAcento(s).replace(/[^a-z0-9]/g, '')
  }

  function achaPalavra(texto, tc, bruto) {
    const palavra = String(bruto)
    const alvos = variantesDaPalavra(palavra)
    const provas = []
    for (let i = 0; i < alvos.length; i++) {
      const v = String(alvos[i])
      if (v.length <= 2) {
        if (new RegExp('\\b' + v + '\\b').test(texto)) {
          provas.push('curta:' + v)
          return { achou: true, provas: provas }
        }
      } else {
        const raiz = v.length > 6 ? v.substring(0, 5) : v
        if (new RegExp('\\b' + raiz).test(texto)) {
          provas.push('raiz:' + raiz)
          return { achou: true, provas: provas }
        }
      }
    }
    if (/[0-9]/.test(palavra)) {
      const cp = palavra.replace(/[^a-z0-9]/g, '')
      if (cp && tc.indexOf(cp) >= 0) return { achou: true, provas: ['numero:' + cp] }
    }
    return { achou: false, provas: provas }
  }

  const COMUNS = ['aco', 'preco', 'frete', 'piso', 'alto', 'baixo', 'novo', 'maior']

  const termos = $app.findRecordsByFilter('termos', 'ativo = true', 'prioridade', 0, 0)
  const listaTermos = []
  for (let i = 0; i < termos.length; i++) listaTermos.push({ nome: termos[i].getString('nome') })

  // pega uma amostra de titulos que entraram
  const not = $app.findRecordsByFilter('noticias', '', '-data_publicacao', 12, 0)
  const amostra = []
  for (let k = 0; k < not.length; k++) {
    const ti = not[k].getString('titulo')
    const t = semAcento(ti)
    const tc = compactar(ti)
    const explicacao = []
    for (let i = 0; i < listaTermos.length; i++) {
      const nome = listaTermos[i].nome
      const partes = semAcento(nome)
        .split(/\s+/)
        .filter(function (p) {
          return (
            p.length > 0 &&
            ['dos', 'das', 'com', 'para', 'por', 'uma', 'de', 'do', 'da', 'e', 'em'].indexOf(p) < 0
          )
        })
      let casadas = 0,
        ancoras = 0
      const detalhe = []
      for (let p = 0; p < partes.length; p++) {
        const ps = String(partes[p])
        const raizP = ps.length > 5 ? ps.substring(0, 5) : ps
        const r = achaPalavra(t, tc, ps)
        if (r.achou) {
          casadas++
          detalhe.push(ps + '=[' + r.provas.join(',') + ']')
          if (COMUNS.indexOf(raizP) < 0) ancoras++
        }
      }
      let passou = false
      if (partes.length === 1) passou = ancoras > 0
      else passou = casadas >= 2 && (ancoras > 0 || casadas >= partes.length)
      if (passou) {
        explicacao.push({ termo: nome, partes: partes, detalhe: detalhe, ancoras: ancoras })
      }
    }
    amostra.push({ titulo: ti.slice(0, 70), casou: explicacao })
  }

  return e.json(200, { termos: listaTermos, amostra: amostra })
})
