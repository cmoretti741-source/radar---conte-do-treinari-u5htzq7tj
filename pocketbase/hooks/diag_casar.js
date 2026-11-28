// Diagnostico: a regra de casamento correta, testada item a item.
routerAdd('GET', '/backend/v1/diag/casar', (e) => {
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
  function pegarTag(bloco, tag) {
    const re = new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>', 'i')
    const m = bloco.match(re)
    if (!m) return ''
    let v = m[1]
    v = v.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    v = v.replace(/<[^>]+>/g, ' ')
    v = v.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    v = v
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&nbsp;/g, ' ')
    return v.replace(/\s+/g, ' ').trim()
  }

  const termos = $app.findRecordsByFilter('termos', 'ativo = true', 'prioridade', 0, 0)
  const regras = []
  for (let i = 0; i < termos.length; i++) {
    const partes = semAcento(termos[i].getString('nome'))
      .split(/\s+/)
      .filter(function (p) {
        return p.length > 2 && ['dos', 'das', 'com', 'para', 'por'].indexOf(p) < 0
      })
    regras.push({ nome: termos[i].getString('nome'), partes: partes })
  }

  const fonte = $app.findFirstRecordByFilter('fontes', "nome ~ 'Siderurgia'")
  let xml = ''
  try {
    const res = $http.send({
      url: fonte.getString('url'),
      method: 'GET',
      timeout: 25,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RadarTreinari/1.0)' },
    })
    xml = new TextDecoder().decode(new Uint8Array(res.body))
  } catch (err) {
    return e.json(200, { erro: String(err), regras: regras })
  }

  const blocos = xml.split(/<item[\s>]/i)
  const resultado = []

  for (let i = 1; i < blocos.length; i++) {
    const b = blocos[i]
    const titulo = pegarTag(b, 'title')
    const resumo = pegarTag(b, 'description').slice(0, 1200)
    if (!titulo) continue

    const t = semAcento(titulo)
    const r = semAcento(resumo)

    let casou = null
    for (let k = 0; k < regras.length; k++) {
      const partes = regras[k].partes
      let noTitulo = 0
      let total = 0
      for (let p = 0; p < partes.length; p++) {
        const pt = t.indexOf(partes[p]) >= 0
        const pr = r.indexOf(partes[p]) >= 0
        if (pt) noTitulo++
        if (pt || pr) total++
      }
      if (total === partes.length && noTitulo > 0) {
        casou = regras[k].nome + ' (titulo:' + noTitulo + '/' + partes.length + ')'
        break
      }
    }

    resultado.push({
      titulo: titulo.slice(0, 60),
      casou: casou,
    })
  }

  const quantos = resultado.filter(function (x) {
    return x.casou
  }).length

  return e.json(200, { regras: regras, casaram: quantos, itens: resultado })
})
