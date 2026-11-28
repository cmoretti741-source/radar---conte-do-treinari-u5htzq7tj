// Diagnostico temporario: a saida HTTP do backend alcanca as fontes?
routerAdd('GET', '/backend/v1/diag/http', (e) => {
  const alvos = ['https://siderurgiabrasil.com.br/feed/', 'https://www.infomoney.com.br/feed/']
  const saida = []
  for (let i = 0; i < alvos.length; i++) {
    try {
      const res = $http.send({
        url: alvos[i],
        method: 'GET',
        timeout: 25,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RadarTreinari/1.0)' },
      })
      let amostra = ''
      try {
        amostra = new TextDecoder().decode(res.body).slice(0, 120)
      } catch (err) {
        amostra = 'erro ao decodificar: ' + String(err)
      }
      saida.push({
        url: alvos[i],
        status: res.statusCode,
        bytes: res.body ? res.body.length : 0,
        amostra: amostra,
      })
    } catch (err) {
      saida.push({ url: alvos[i], erro: String(err) })
    }
  }
  return e.json(200, { saida: saida })
})
