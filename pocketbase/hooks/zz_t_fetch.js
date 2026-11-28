// O motor le a URL da fonte. O host bloqueia o fetch do pod?
routerAdd('POST', '/backend/v1/t/fetch', (e) => {
  const fontes = $app.findRecordsByFilter('fontes', 'ativo = true', '', 0, 0)
  const out = []
  for (let i = 0; i < fontes.length && i < 3; i++) {
    const url = fontes[i].getString('url')
    try {
      const res = $http.send({
        url: url,
        method: 'GET',
        timeout: 25,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RadarTreinari/1.0)' },
      })
      const bruto = new TextDecoder().decode(new Uint8Array(res.body))
      const temItem = bruto.indexOf('<item') >= 0
      const m = bruto.match(/<pubDate[^>]*>([^<]*)</i)
      out.push({
        fonte: fontes[i].getString('nome'),
        status: res.statusCode,
        bytes: bruto.length,
        temItem: temItem,
        itens: (bruto.match(/<item[\s>]/gi) || []).length,
        primeiraData: m ? m[1] : 'sem pubDate',
      })
    } catch (err) {
      out.push({ fonte: fontes[i].getString('nome'), erro: String(err) })
    }
  }
  return e.json(200, { out: out })
})
