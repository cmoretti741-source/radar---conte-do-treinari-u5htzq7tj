// Sonda de ROTAS do Higgsfield: descobre o caminho de submissao de geracao
// SEM gastar credito.
//
// Truque: POST com corpo vazio. Se a rota existe, o validador recusa (422/400
// com "prompt required"). Se nao existe, e 404. Nenhum dos dois gera nada.
routerAdd('POST', '/backend/v1/higgsfield/rotas', (e) => {
  const corpo = e.requestInfo().body || {}
  const esperada = $secrets.get('TESTE_KEY') || ''
  if (esperada === '' || String(corpo.chave || '') !== esperada) {
    return e.json(401, { ok: false, erro: 'chave invalida' })
  }

  const keyId = $secrets.get('HIGGSFIELD_KEY_ID') || ''
  const keySecret = $secrets.get('HIGGSFIELD_KEY_SECRET') || ''
  const auth = { Authorization: 'Key ' + keyId + ':' + keySecret }

  function texto(res) {
    try {
      if (typeof res.body === 'string') return res.body
      const n = res.body.length
      const u8 = new Uint8Array(n)
      for (let i = 0; i < n; i++) u8[i] = res.body[i] & 255
      return new TextDecoder('utf-8').decode(u8)
    } catch (_) {
      return ''
    }
  }

  function tentar(metodo, caminho, corpoJson) {
    const d = { metodo: metodo, caminho: caminho }
    try {
      const cab = { ...auth }
      const opt = {
        url: 'https://api.higgsfield.ai/' + caminho,
        method: metodo,
        headers: cab,
        timeout: 25,
      }
      if (corpoJson !== undefined) {
        opt.headers = { ...cab, 'Content-Type': 'application/json' }
        opt.body = JSON.stringify(corpoJson)
      }
      const res = $http.send(opt)
      d.status = res.statusCode
      d.corpo = texto(res).substring(0, 300)
      d.existe =
        res.statusCode === 404
          ? 'ROTA NAO EXISTE'
          : res.statusCode === 401
            ? 'chave recusada'
            : 'ROTA EXISTE (recusou o corpo vazio)'
    } catch (err) {
      d.erro = String(err)
    }
    return d
  }

  const saida = {}
  saida.submit = []
  // Candidatos de submissao. Corpo vazio: nao gera nada em nenhum caso.
  saida.submit.push(tentar('POST', 'higgsfield-ai/soul/v2/standard', {}))
  saida.submit.push(tentar('POST', 'v1/higgsfield-ai/soul/v2/standard', {}))
  saida.submit.push(tentar('POST', 'generate/higgsfield-ai/soul/v2/standard', {}))
  saida.submit.push(tentar('POST', 'requests', {}))

  // GETs conhecidos, so para confirmar que a base responde.
  saida.gets = []
  saida.gets.push(tentar('GET', 'models', undefined))

  // Parametros exatos do modelo: o schema diz o que a submissao aceita.
  try {
    const res = $http.send({
      url: 'https://api.higgsfield.ai/models',
      method: 'GET',
      headers: auth,
      timeout: 25,
    })
    const bruto = JSON.parse(texto(res))
    const itens = bruto.items || []
    for (let i = 0; i < itens.length; i++) {
      if (String(itens[i].slug).indexOf('soul') >= 0) {
        saida.modelo = itens[i]
        break
      }
    }
  } catch (err) {
    saida.erroModelo = String(err)
  }

  return e.json(200, { ok: true, sonda: saida })
})
