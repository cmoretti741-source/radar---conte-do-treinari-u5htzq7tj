// Diagnostico: qual e o tipo real de res.body neste runtime?
routerAdd('GET', '/backend/v1/diag/tipo', (e) => {
  let res
  try {
    res = $http.send({
      url: 'https://www.infomoney.com.br/feed/',
      method: 'GET',
      timeout: 25,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RadarTreinari/1.0)' },
    })
  } catch (err) {
    return e.json(200, { falhou: String(err) })
  }

  const b = res.body
  const info = {
    status: res.statusCode,
    tipo: typeof b,
    ehArray: Array.isArray(b),
    construtor: b && b.constructor ? String(b.constructor.name) : 'sem construtor',
    temLength: b && typeof b.length === 'number' ? b.length : null,
    primeiros3: null,
    chaves: null,
  }

  try {
    info.primeiros3 = [b[0], b[1], b[2]]
  } catch (err) {
    info.primeiros3 = 'erro: ' + String(err)
  }

  try {
    info.chaves = Object.keys(b).slice(0, 8)
  } catch (err) {
    info.chaves = 'erro: ' + String(err)
  }

  // tentativas de conversao
  const tentativas = {}
  try {
    tentativas.uint8 = new TextDecoder().decode(new Uint8Array(b)).slice(0, 80)
  } catch (err) {
    tentativas.uint8 = 'erro: ' + String(err)
  }
  try {
    tentativas.direto = String(b).slice(0, 80)
  } catch (err) {
    tentativas.direto = 'erro: ' + String(err)
  }
  try {
    tentativas.json = res.json ? JSON.stringify(res.json).slice(0, 80) : 'sem res.json'
  } catch (err) {
    tentativas.json = 'erro: ' + String(err)
  }

  return e.json(200, { info: info, tentativas: tentativas })
})
