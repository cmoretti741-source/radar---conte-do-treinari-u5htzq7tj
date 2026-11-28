// A data do feed passa pelo filtro de janela? Onde o item morre?
routerAdd('POST', '/backend/v1/t/janela', (e) => {
  function pegarTag(bloco, tag) {
    const re = new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>', 'i')
    const m = bloco.match(re)
    if (!m) return ''
    let v = m[1]
    v = v.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    v = v.replace(/<[^>]+>/g, ' ')
    return v.replace(/\s+/g, ' ').trim()
  }

  const fonte = $app.findFirstRecordByFilter('fontes', "nome ~ 'Siderurgia'")
  const res = $http.send({
    url: fonte.getString('url'),
    method: 'GET',
    timeout: 25,
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RadarTreinari/1.0)' },
  })
  const xml = new TextDecoder().decode(new Uint8Array(res.body))

  const desde = new Date()
  desde.setDate(desde.getDate() - 7)

  const blocos = xml.split(/<item[\s>]/i)
  const out = []
  for (let i = 1; i < blocos.length && i <= 5; i++) {
    const b = blocos[i]
    const dataStr = pegarTag(b, 'pubDate')
    const quando = new Date(dataStr)
    const invalida = isNaN(quando.getTime())
    const antes = invalida ? false : quando < desde
    out.push({
      titulo: pegarTag(b, 'title').slice(0, 45),
      dataStr: dataStr,
      parseada: String(quando),
      invalida: invalida,
      antesDaJanela: antes,
      passa: !antes,
    })
  }

  return e.json(200, {
    desde: String(desde),
    agora: String(new Date()),
    itens: out,
  })
})
