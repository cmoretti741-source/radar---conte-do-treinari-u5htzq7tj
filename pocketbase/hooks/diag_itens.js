// Diagnostico: o que cada item traz de titulo, data e resumo de fato?
routerAdd('GET', '/backend/v1/diag/itens', (e) => {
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

  const alvo = e.requestInfo().query.termo || 'aço'
  const fontes = $app.findRecordsByFilter('fontes', 'ativo = true', '', 0, 0)
  const saida = []

  for (let f = 0; f < fontes.length && f < 2; f++) {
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
      saida.push({ fonte: fonte.getString('nome'), erro: String(err) })
      continue
    }

    const blocos = xml.split(/<item[\s>]/i)
    const amostra = []
    for (let i = 1; i < blocos.length && amostra.length < 6; i++) {
      const b = blocos[i]
      const titulo = pegarTag(b, 'title')
      const resumo = pegarTag(b, 'description').slice(0, 1200)
      const dataStr = pegarTag(b, 'pubDate')
      const quando = new Date(dataStr)
      amostra.push({
        titulo: titulo.slice(0, 80),
        data_crua: dataStr,
        data_parseada: String(quando),
        data_valida: !isNaN(quando.getTime()),
        resumo_tem_alvo: resumo.toLowerCase().indexOf(alvo.toLowerCase()) >= 0,
        titulo_tem_alvo: titulo.toLowerCase().indexOf(alvo.toLowerCase()) >= 0,
        resumo_primeiros: resumo.slice(0, 100),
      })
    }
    saida.push({ fonte: fonte.getString('nome'), itens: amostra })
  }

  return e.json(200, { alvo_procurado: alvo, fontes: saida })
})
