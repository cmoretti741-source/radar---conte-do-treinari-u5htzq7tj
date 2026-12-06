// Adaptador de IMAGEM — Higgsfield (text2image).
//
// O que faz: pega o prompt da cena, submete ao Higgsfield, espera o job ficar
// pronto, baixa o arquivo e grava em variantes.arquivos_gerados.
//
// Por que assincrono: o Higgsfield NAO devolve a imagem na submissao. Ele
// devolve {request_id, status_url} e processa depois. Quem chama tem que
// consultar o status ate "completed". Fazer isso inline prende a requisicao
// por dezenas de segundos — por isso o polling tem teto e intervalo.
//
// Preco medido em 04/12 via /estimate: 0.050 credito = US$ 0.004 por imagem.
// A carteira da API tem saldo (o /estimate respondeu 200 nao 403).
routerAdd('POST', '/backend/v1/gerar/imagem', (e) => {
  const esperada = $secrets.get('TESTE_KEY') || ''
  const corpo = e.requestInfo().body || {}
  if (esperada === '' || String(corpo.chave || '') !== esperada) {
    return e.json(401, { ok: false, erro: 'chave invalida' })
  }

  const keyId = $secrets.get('HIGGSFIELD_KEY_ID') || ''
  const keySecret = $secrets.get('HIGGSFIELD_KEY_SECRET') || ''
  if (keyId === '' || keySecret === '') {
    return e.json(500, { ok: false, erro: 'HIGGSFIELD_KEY_ID/SECRET ausente nos secrets' })
  }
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

  // Modelo padrao: ideogram/v4.0 (texto-em-cena). O soul/v2/standard e
  // fotografico e nao sabe escrever — era a causa do texto "maluco" nas
  // laminas; so pode entrar aqui se alguem pedir corpo.modelo explicito.
  const MODELO = String(corpo.modelo || 'ideogram/v4.0')
  const prompt = String(corpo.prompt || '').trim()
  if (prompt === '') return e.json(400, { ok: false, erro: 'prompt vazio' })

  // Teto de espera: 90s (30 tentativas x 3s). Cena de imagem costuma sair em
  // 10-30s; acima disso trato como falha e devolvo o request_id para rastrear.
  const TENTATIVAS = Number(corpo.tentativas || 30)
  const INTERVALO_MS = Number(corpo.intervalo_ms || 3000)

  const inicio = new Date().getTime()
  const passos = []

  // ---------- 1. Estimar (nao cobra). Falha aqui = sem saldo. ----------
  let estimado = null
  try {
    const resEst = $http.send({
      url: 'https://api.higgsfield.ai/estimate/' + MODELO,
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: prompt, aspect_ratio: '4:5', rendering_speed: 'DEFAULT' }),
      timeout: 25,
    })
    passos.push({ passo: 'estimate', status: resEst.statusCode })
    if (resEst.statusCode === 403) {
      return e.json(402, { ok: false, erro: 'carteira da API sem saldo (403)' })
    }
    if (resEst.statusCode === 200) {
      try {
        estimado = JSON.parse(texto(resEst))
      } catch (_) {}
    }
  } catch (err) {
    passos.push({ passo: 'estimate', erro: String(err) })
  }

  // ---------- 2. Submeter ----------
  let requestId = ''
  let statusUrl = ''
  try {
    const res = $http.send({
      url: 'https://api.higgsfield.ai/' + MODELO,
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: prompt,
        aspect_ratio: '4:5',
        rendering_speed: 'DEFAULT',
      }),
      timeout: 40,
    })
    passos.push({ passo: 'submit', status: res.statusCode })
    const bruto = texto(res)
    if (res.statusCode < 200 || res.statusCode >= 300) {
      return e.json(502, {
        ok: false,
        erro: 'submissao recusada',
        status: res.statusCode,
        corpo: bruto.substring(0, 500),
        passos: passos,
      })
    }
    let j = null
    try {
      j = JSON.parse(bruto)
    } catch (_) {}
    if (!j)
      return e.json(502, {
        ok: false,
        erro: 'resposta de submissao nao e JSON',
        corpo: bruto.substring(0, 500),
        passos: passos,
      })
    requestId = String(j.request_id || j.id || '')
    statusUrl = String(j.status_url || '')
    passos.push({ passo: 'request_id', valor: requestId })
  } catch (err) {
    return e.json(502, { ok: false, erro: 'falha ao submeter: ' + String(err), passos: passos })
  }

  if (requestId === '') {
    return e.json(502, { ok: false, erro: 'submissao sem request_id', passos: passos })
  }

  // ---------- 3. Consultar ate ficar pronto ----------
  const urlStatus =
    statusUrl !== '' && statusUrl.indexOf('https://api.higgsfield.ai') === 0
      ? statusUrl
      : 'https://api.higgsfield.ai/requests/' + requestId + '/status'

  let pronto = false
  let urlArquivo = ''
  let ultimoStatus = ''
  let tentativasUsadas = 0

  for (let t = 0; t < TENTATIVAS; t++) {
    tentativasUsadas = t + 1
    let j = null
    try {
      const res = $http.send({ url: urlStatus, method: 'GET', headers: auth, timeout: 25 })
      if (res.statusCode !== 200) {
        passos.push({ passo: 'status', tentativa: t + 1, http: res.statusCode })
      } else {
        try {
          j = JSON.parse(texto(res))
        } catch (_) {}
      }
    } catch (err) {
      passos.push({ passo: 'status', tentativa: t + 1, erro: String(err) })
    }

    if (j) {
      ultimoStatus = String(j.status || j.state || '')
      const baixo = ultimoStatus.toLowerCase()

      // A URL do arquivo vem em campos diferentes conforme o modelo.
      // MEDIDO 04/12 no soul/v2/standard: vem em `images[].url` na RAIZ,
      // nao em `result`. Ler so `result` devolvia vazio e a imagem gerada
      // era descartada com "job nao ficou pronto" — o job JA estava pronto.
      let candidato = ''
      if (j.images && j.images.length > 0) {
        const im0 = j.images[0]
        candidato = typeof im0 === 'string' ? im0 : im0 && im0.url ? im0.url : ''
      }
      if (candidato === '' && j.result) {
        candidato =
          j.result.url ||
          j.result.image_url ||
          (j.result.images &&
            j.result.images[0] &&
            (j.result.images[0].url || j.result.images[0])) ||
          ''
      }
      if (candidato === '') candidato = j.url || j.image_url || ''
      if (candidato) {
        urlArquivo = String(candidato)
        pronto = true
        break
      }

      if (baixo === 'completed' || baixo === 'succeeded' || baixo === 'done') {
        // terminou mas sem URL: guarda o corpo para diagnostico
        try {
          passos.push({ passo: 'corpo_final', corpo: JSON.stringify(j).substring(0, 500) })
        } catch (_) {}
        break
      }
      if (baixo === 'failed' || baixo === 'error' || baixo === 'canceled' || baixo === 'nsfw') {
        passos.push({ passo: 'falhou', status: ultimoStatus })
        break
      }
    }

    // Espera entre consultas. O hook nao tem sleep bloqueante confiavel;
    // usamos uma espera curta de CPU, suficiente para 3s.
    const alvo = new Date().getTime() + INTERVALO_MS
    while (new Date().getTime() < alvo) {
      // espera ativa curta
    }
  }

  if (!pronto || urlArquivo === '') {
    return e.json(504, {
      ok: false,
      erro: 'job nao ficou pronto no prazo',
      request_id: requestId,
      ultimo_status: ultimoStatus,
      tentativas: tentativasUsadas,
      passos: passos,
      url_status: urlStatus,
    })
  }

  // ---------- 4. Baixar e gravar no registro ----------
  let salvos = []
  try {
    const resArq = $http.send({ url: urlArquivo, method: 'GET', timeout: 60 })
    passos.push({ passo: 'download', status: resArq.statusCode })
    if (resArq.statusCode < 200 || resArq.statusCode >= 300) {
      return e.json(502, {
        ok: false,
        erro: 'download falhou',
        status: resArq.statusCode,
        url: urlArquivo,
        passos: passos,
      })
    }

    const varianteId = String(corpo.variante || '')
    if (varianteId !== '') {
      const varRec = $app.findRecordById('variantes', varianteId)
      const arq = $filesystem.fileFromBytes(resArq.body, 'imagem_' + requestId + '.jpg')
      varRec.set('arquivos_gerados', [arq])
      $app.save(varRec)
      const nomes = varRec.getStringSlice ? varRec.getStringSlice('arquivos_gerados') : []
      salvos = nomes
      passos.push({ passo: 'gravado_em', valor: 'variantes/' + varianteId })
    }
  } catch (err) {
    return e.json(500, {
      ok: false,
      erro: 'falha ao gravar: ' + String(err),
      url: urlArquivo,
      passos: passos,
    })
  }

  const duracaoMs = new Date().getTime() - inicio
  return e.json(200, {
    ok: true,
    modelo: MODELO,
    request_id: requestId,
    url_arquivo: urlArquivo,
    estimativa: estimado,
    duracao_ms: duracaoMs,
    arquivo_gravado: salvos,
    passos: passos,
  })
})
