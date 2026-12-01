// BANCADA DE TESTE — parte C. Ver zz_bancada_a.js para o cabeçalho completo.

// Lista o vinculo rede x tipo de criativo como ele esta no banco.
routerAdd('POST', '/backend/v1/teste/vinculos', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const rs = $app.findRecordsByFilter('rede_tipos', '', 'tipo_rede', 0, 0)
  const lista = []
  for (let i = 0; i < rs.length; i++) {
    const r = rs[i]
    let nomeTipo = ''
    try {
      nomeTipo = $app
        .findRecordById('tipos_criativo', r.getString('tipo_criativo'))
        .getString('nome')
    } catch (_) {
      nomeTipo = '(tipo apagado)'
    }
    lista.push({
      id: r.id,
      rede: r.getString('tipo_rede'),
      tipo: nomeTipo,
      ativo: !!r.getBool('ativo'),
    })
  }
  return e.json(200, { ok: true, total: lista.length, vinculos: lista })
})

// Mostra os limites que cada rede tem hoje (caracteres, gancho, hashtags).
// "Formatos permitidos" NAO mora mais aqui: virou o vinculo Rede x Tipos.
routerAdd('POST', '/backend/v1/teste/regras', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const rs = $app.findRecordsByFilter('regras_engajamento', '', 'tipo_rede', 0, 0)
  const lista = []
  for (let i = 0; i < rs.length; i++) {
    const r = rs[i]
    lista.push({
      id: r.id,
      tipo_rede: r.getString('tipo_rede'),
      limite_caracteres: r.getInt('limite_caracteres'),
      gancho_ate: r.getInt('gancho_ate'),
      max_hashtags: r.getInt('max_hashtags'),
      melhor_horario: r.getString('melhor_horario'),
    })
  }
  return e.json(200, { ok: true, total: lista.length, regras: lista })
})

// Lista os canais cadastrados: rede, voz e conta.
routerAdd('POST', '/backend/v1/teste/canais', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const cs = $app.findRecordsByFilter('canais', '', 'nome', 0, 0)
  const lista = []
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i]
    lista.push({
      id: c.id,
      nome: c.getString('nome'),
      tipo_rede: c.getString('tipo_rede'),
      voz: c.getString('voz'),
      ativo: !!c.getBool('ativo'),
      perfil_ref: c.getString('perfil_ref'),
    })
  }
  return e.json(200, { ok: true, total: lista.length, canais: lista })
})

// Baixa o CORPO da matéria a partir da URL e diz quanto texto conseguiu.
// Mede o que é possível por portal: a coleta guarda só titulo+description.
routerAdd('POST', '/backend/v1/teste/baixar', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const url = String(corpo.url || '').trim()
  if (url === '') return e.badRequestError('Informe a url.')

  var status = 0
  var html = ''
  var erro = ''
  try {
    const res = $http.send({
      url: url,
      method: 'GET',
      timeout: 25,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'pt-BR,pt;q=0.9',
      },
    })
    status = res.statusCode
    if (res.body && res.body.length) {
      html = String(new TextDecoder().decode(new Uint8Array(res.body)))
    }
  } catch (err) {
    erro = String(err).substring(0, 200)
  }

  function extrair(h) {
    var s = String(h || '')
    s = s.replace(/<script[\s\S]*?<\/script>/gi, ' ')
    s = s.replace(/<style[\s\S]*?<\/style>/gi, ' ')
    s = s.replace(/<!--[\s\S]*?-->/g, ' ')
    var ps = s.match(/<p[^>]*>([\s\S]*?)<\/p>/gi) || []
    var out = []
    for (var i = 0; i < ps.length; i++) {
      var t = ps[i].replace(/<[^>]+>/g, ' ')
      t = t
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/\s+/g, ' ')
        .trim()
      if (t.length >= 60) out.push(t)
    }
    return out
  }

  const paragrafos = extrair(html)
  const texto = paragrafos.join('\n\n')
  const palavras = texto.split(/\s+/).filter(function (p) {
    return p.length > 0
  }).length
  const resumo = String(corpo.resumo || '')
  const palavrasResumo = resumo.split(/\s+/).filter(function (p) {
    return p.length > 0
  }).length

  return e.json(200, {
    ok: status === 200 && palavras > 50,
    url: url,
    status: status,
    erro: erro,
    html_bytes: html.length,
    paragrafos: paragrafos.length,
    palavras_corpo: palavras,
    palavras_resumo: palavrasResumo,
    ganho: palavras - palavrasResumo,
    inicio: texto.substring(0, 400),
  })
})

// Lista as notícias coletadas com o tamanho do resumo.
// Serve para escolher fonte com substância: a coleta traz só titulo+description
// do RSS, então o resumo é TUDO que a IA tem.
routerAdd('POST', '/backend/v1/teste/noticias', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const limite = Number(corpo.limite || 200)
  const ns = $app.findRecordsByFilter('noticias', '', '-created', limite, 0)
  const lista = []
  for (let i = 0; i < ns.length; i++) {
    const n = ns[i]
    lista.push({
      id: n.id,
      titulo: n.getString('titulo'),
      fonte: n.getString('fonte'),
      url: n.getString('url'),
      resumo_palavras: String(n.getString('resumo') || '')
        .split(/\s+/)
        .filter(function (p) {
          return p.length > 0
        }).length,
      termo: n.getString('termo'),
      virou_conteudo: !!n.getBool('virou_conteudo'),
    })
  }
  return e.json(200, { ok: true, total: lista.length, noticias: lista })
})
