// Diagnostico do Higgsfield: diz se as chaves gravadas nos secrets autenticam
// e se a carteira da API tem saldo. NUNCA devolve o valor da chave.
//
// Por que existe: o Higgsfield tem DUAS carteiras — a do plano (app/MCP) e a
// da API (HTTP). Saldo no plano nao paga chamada de API. Sem esta sonda, a
// unica forma de descobrir e tentar gerar e receber 403.
routerAdd('POST', '/backend/v1/higgsfield/sonda', (e) => {
  const corpo = e.requestInfo().body || {}
  const esperada = $secrets.get('TESTE_KEY') || ''
  if (esperada === '' || String(corpo.chave || '') !== esperada) {
    return e.json(401, { ok: false, erro: 'chave invalida' })
  }

  const keyId = $secrets.get('HIGGSFIELD_KEY_ID') || ''
  const keySecret = $secrets.get('HIGGSFIELD_KEY_SECRET') || ''
  const legado = $secrets.get('HIGGSFIELD_API_KEY') || ''

  const saida = {
    secrets: {
      HIGGSFIELD_KEY_ID: keyId !== '' ? 'presente' : 'AUSENTE',
      HIGGSFIELD_KEY_SECRET: keySecret !== '' ? 'presente' : 'AUSENTE',
      HIGGSFIELD_API_KEY: legado !== '' ? 'presente' : 'AUSENTE',
    },
    formato_id: keyId !== '' ? keyId.length + ' chars' : '-',
  }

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

  function tentar(rotulo, cabecalho) {
    const d = { rotulo: rotulo }
    try {
      // Request inexistente: 404 = autenticou; 401 = chave ruim.
      const res = $http.send({
        url: 'https://api.higgsfield.ai/requests/00000000-0000-0000-0000-000000000000/status',
        method: 'GET',
        headers: cabecalho,
        timeout: 25,
      })
      d.status = res.statusCode
      d.interpretacao =
        res.statusCode === 404
          ? 'AUTENTICOU (404 = request inexistente, credencial valida)'
          : res.statusCode === 401
            ? 'CHAVE RECUSADA'
            : 'status inesperado'
      d.corpo = texto(res).substring(0, 300)
    } catch (err) {
      d.erro = String(err)
    }
    return d
  }

  // /estimate precifica sem cobrar nada. E o unico teste que revela a CARTEIRA
  // da API sem gastar: 403 aqui e saldo, nao credencial (a credencial ja provou
  // no teste 404 acima).
  function estimar(modelo) {
    const d = { modelo: modelo }
    try {
      const res = $http.send({
        url: 'https://api.higgsfield.ai/estimate/' + modelo,
        method: 'POST',
        headers: {
          Authorization: 'Key ' + keyId + ':' + keySecret,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          prompt: 'industrial factory floor, overcast light, documentary photo',
        }),
        timeout: 25,
      })
      d.status = res.statusCode
      d.corpo = texto(res).substring(0, 400)
      d.leitura =
        res.statusCode === 200
          ? 'CARTEIRA COM SALDO (consegue precificar)'
          : res.statusCode === 403
            ? 'CARTEIRA VAZIA / SEM CREDITO (403)'
            : res.statusCode === 404
              ? 'modelo nao existe na API (credencial ok)'
              : 'status inesperado'
    } catch (err) {
      d.erro = String(err)
    }
    return d
  }

  saida.testes = []
  if (keyId !== '' && keySecret !== '') {
    saida.testes.push(
      tentar('Key ID:Secret (formato da doc)', { Authorization: 'Key ' + keyId + ':' + keySecret }),
    )
    if (corpo.estimar === true) {
      // O fluxo real usa ideogram/v4.0 (texto-em-cena); soul/v2/standard só
      // fica aqui como referência de preço, para comparar a carteira.
      const MODELOS = ['ideogram/v4.0', 'higgsfield-ai/soul/v2/standard']
      saida.estimativas = []
      for (let m = 0; m < MODELOS.length; m++) saida.estimativas.push(estimar(MODELOS[m]))
    }
  }
  if (legado !== '') {
    saida.testes.push(
      tentar('HIGGSFIELD_API_KEY como Bearer', { Authorization: 'Bearer ' + legado }),
    )
    saida.testes.push(tentar('HIGGSFIELD_API_KEY como Key', { Authorization: 'Key ' + legado }))
  }

  return e.json(200, { ok: true, sonda: saida })
})
