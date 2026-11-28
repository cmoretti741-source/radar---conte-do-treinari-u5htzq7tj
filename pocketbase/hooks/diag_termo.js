// Diagnostico: por que a materia do Trump casou com um termo de aco?
routerAdd('GET', '/backend/v1/diag/termo', (e) => {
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

  // prova da funcao com palavra acentuada
  const prova = {
    aco_acentuado: semAcento('aço'),
    importacao: semAcento('importação'),
    preco: semAcento('preço'),
  }

  let noticia
  try {
    noticia = $app.findRecordById('noticias', 'fraeajoy0ps4u3d')
  } catch (err) {
    return e.json(200, { erro: 'noticia nao encontrada', prova: prova })
  }

  const texto = semAcento(noticia.getString('titulo') + ' ' + noticia.getString('resumo'))
  const termos = $app.findRecordsByFilter('termos', '', '', 0, 0)
  const detalhe = []

  for (let i = 0; i < termos.length; i++) {
    const nome = termos[i].getString('nome')
    const partes = semAcento(nome)
      .split(/\s+/)
      .filter(function (p) {
        return p.length > 2 && ['dos', 'das', 'com', 'para', 'por'].indexOf(p) < 0
      })
    const achou = []
    const falta = []
    for (let p = 0; p < partes.length; p++) {
      if (texto.indexOf(partes[p]) >= 0) achou.push(partes[p])
      else falta.push(partes[p])
    }
    detalhe.push({
      termo: nome,
      termo_normalizado: semAcento(nome),
      exige: partes,
      achou: achou,
      falta: falta,
      casaria: falta.length === 0,
    })
  }

  return e.json(200, {
    prova: prova,
    termo_gravado_na_noticia: noticia.getString('termo'),
    detalhe: detalhe,
    trecho_texto: texto.slice(0, 300),
  })
})
