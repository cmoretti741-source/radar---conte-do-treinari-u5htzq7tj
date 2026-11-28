// Diagnostico: quantos itens das fontes passam em cada etapa do filtro?
routerAdd('GET', '/backend/v1/diag/filtro', (e) => {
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
  const lista = []
  for (let i = 0; i < termos.length; i++) lista.push(termos[i].getString('nome'))

  const fontes = $app.findRecordsByFilter('fontes', 'ativo = true', '', 0, 0)
  const porFonte = []

  for (let f = 0; f < fontes.length; f++) {
    const fonte = fontes[f]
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
      porFonte.push({ fonte: fonte.getString('nome'), erro: String(err) })
      continue
    }

    const blocos = xml.split(/<item[\s>]/i)
    const total = blocos.length - 1
    const casados = []
    const antigos = []
    const janela = new Date()
    janela.setDate(janela.getDate() - 7)

    for (let i = 1; i <= total; i++) {
      const b = blocos[i]
      const titulo = pegarTag(b, 'title')
      const resumo = pegarTag(b, 'description').slice(0, 1200)
      const dataStr = pegarTag(b, 'pubDate')
      const quando = new Date(dataStr)

      if (!isNaN(quando.getTime()) && quando < janela) {
        antigos.push({ titulo: titulo.slice(0, 50), data: dataStr })
        continue
      }

      const t = semAcento(titulo)
      const r = semAcento(resumo)
      let bateu = null
      for (let k = 0; k < lista.length; k++) {
        const partes = semAcento(lista[k])
          .split(/\s+/)
          .filter(function (p) {
            return p.length > 2 && ['dos', 'das', 'com', 'para', 'por'].indexOf(p) < 0
          })
        let tudo = true
        let noTitulo = 0
        for (let p = 0; p < partes.length; p++) {
          const pt = t.indexOf(partes[p]) >= 0
          const pr = r.indexOf(partes[p]) >= 0
          if (pt) noTitulo++
          if (!pt && !pr) {
            tudo = false
            break
          }
        }
        if (tudo && noTitulo > 0) {
          bateu = lista[k]
          break
        }
      }
      if (bateu) casados.push({ titulo: titulo.slice(0, 70), termo: bateu, data: dataStr })
    }

    porFonte.push({
      fonte: fonte.getString('nome'),
      total_itens: total,
      fora_da_janela: antigos.length,
      casaram: casados.length,
      exemplos: casados.slice(0, 5),
      exemplos_antigos: antigos.slice(0, 3),
    })
  }

  return e.json(200, { termos: lista, fontes: porFonte })
})
