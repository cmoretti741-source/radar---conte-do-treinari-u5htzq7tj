// TESTE POR LINK (11/12) — POST /backend/v1/teste/por_link
//
// Nova opção da bancada, pedida pelo Carlos: em vez da notícia mais recente,
// o usuário cola o LINK de uma notícia e o teste usa ELA.
//
// Esta rota só resolve a ORIGEM da notícia — valida o link, reaproveita a
// notícia já gravada quando a URL já existe, e senão lê a página (mesmo
// $http.send da captura), extrai título e texto e grava em `noticias`.
//
// A GERAÇÃO em si NÃO é duplicada aqui: o JSVM não permite um hook importar
// outro, e a rota /backend/v1/teste/um_por_tipo (teste_um_por_tipo.js) já
// aceita `noticia` opcional no corpo. A tela chama esta rota primeiro e depois
// chama aquela com noticia = id devolvido aqui. Assim a bancada tem um único
// caminho de geração (grade Rede×Tipo, contas, IA, marca teste-), e o que muda
// é só de onde vem a notícia.
//
// Igual à bancada: não coleta nas fontes, não registra em "disparos", não
// consome o limite do dia, não publica. A notícia gravada por link não entra
// no fluxo normal: o motor só usa as notícias que ELE captura agora (e a
// captura deduplica por URL — esta não será recapturada).
//
// Autenticação igual às rotas de teste: exige sessão do painel.
routerAdd('POST', '/backend/v1/teste/por_link', (e) => {
  if (!(e.auth && e.auth.id)) return e.unauthorizedError('Precisa estar autenticado.')

  const cab = e.requestInfo().body || {}
  const clienteId = String(cab.cliente || '')
  if (!clienteId) return e.badRequestError('Informe o cliente.')

  const link = String(cab.link || '').trim()
  if (link === '') return e.badRequestError('Cole o link da notícia.')
  if (!/^https?:\/\/.+/i.test(link)) {
    return e.badRequestError(
      'Link inválido. Use o endereço completo, começando com http:// ou https://.',
    )
  }

  function esc(s) {
    return String(s || '').replace(/'/g, "\\'")
  }

  // 1) URL já cadastrada para este cliente? Reaproveita — nada de duplicar.
  let existente = []
  try {
    existente = $app.findRecordsByFilter(
      'noticias',
      "cliente = '" + clienteId + "' && url = '" + esc(link) + "'",
      '-created',
      1,
      0,
    )
  } catch (_) {
    existente = []
  }
  if (existente.length > 0) {
    const n = existente[0]
    return e.json(200, {
      ok: true,
      noticia_id: n.id,
      titulo: n.getString('titulo'),
      fonte: n.getString('fonte'),
      reutilizada: true,
      mensagem: 'Notícia já estava no Radar — o teste vai usar a que já existe.',
    })
  }

  // 2) Lê a página. Mesma mecânica da captura de fontes (captura_no_clique.js).
  let res
  try {
    res = $http.send({
      url: link,
      method: 'GET',
      timeout: 45,
      headers: { 'User-Agent': 'Radar/1.0 (+treinari)' },
    })
  } catch (err) {
    return e.badRequestError(
      'Não consegui acessar o link. Confira o endereço e se a página está no ar.',
    )
  }
  if (res.statusCode !== 200) {
    return e.badRequestError(
      'A página respondeu com erro (código ' + res.statusCode + '). Tente outro link.',
    )
  }

  let html = ''
  try {
    html = String(new TextDecoder().decode(new Uint8Array(res.body)))
  } catch (_) {
    html = ''
  }
  if (html === '') {
    return e.badRequestError('Não consegui ler o conteúdo dessa página.')
  }

  // Decodifica entidades comuns e numéricas (o texto vai para a IA e para a
  // fila — não pode chegar "&amp;" no meio do parágrafo).
  function decodificar(s) {
    let t = String(s || '')
    t = t.replace(/&#(\d+);/g, function (m, d) {
      try {
        return String.fromCharCode(parseInt(d, 10))
      } catch (_) {
        return m
      }
    })
    t = t.replace(/&#x([0-9a-fA-F]+);/g, function (m, h) {
      try {
        return String.fromCharCode(parseInt(h, 16))
      } catch (_) {
        return m
      }
    })
    return t
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&#39;/g, "'")
      .replace(/&nbsp;/g, ' ')
      .replace(/&ldquo;/g, '\u201c')
      .replace(/&rdquo;/g, '\u201d')
  }

  function limpo(s) {
    return decodificar(String(s || ''))
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }

  // Mata o que não é matéria antes de procurar texto.
  html = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<(nav|header|footer|aside|form|svg)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')

  // Título: og:title, depois <title>.
  let titulo = ''
  let m = html.match(/<meta[^>]+property=["']og:title["'][^>]*>/i)
  if (m) {
    const c = String(m[0]).match(/content=["']([^"']*)["']/i)
    if (c) titulo = limpo(c[1])
  }
  if (titulo === '') {
    m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
    if (m) titulo = limpo(m[1])
  }
  titulo = titulo.replace(/\s*[\|\-–—]\s*[^|\-–—]{0,40}\s*$/, '').trim() // tira " ... - Nome do Site"
  if (titulo === '') {
    return e.badRequestError('Não encontrei o título da notícia nessa página.')
  }

  // Corpo: parágrafos <p> da página (o que sobrou depois de matar script/
  // estilo/navegação). Guarda o texto mais longo que couber.
  let corpo = ''
  const blocos = html.split(/<\/p>/i)
  const pedacos = []
  for (let b = 0; b < blocos.length; b++) {
    const p = limpo(
      blocos[b].replace(/^[\s\S]*?<p[^>]*>/i, function (mm) {
        return ' '
      }),
    )
    if (p.length >= 40) pedacos.push(p)
    if (pedacos.join('\n').length > 8000) break
  }
  corpo = pedacos.join('\n')
  if (corpo.length < 200) {
    // Página sem <p> legível (paywall, conteúdo via JS): cai no meta
    // description, que a maioria dos sites de notícia preenche.
    m = html.match(/<meta[^>]+(?:property=["']og:description["']|name=["']description["'])[^>]*>/i)
    if (m) {
      const c = String(m[0]).match(/content=["']([^"']*)["']/i)
      if (c) corpo = limpo(c[1])
    }
  }
  if (corpo.length < 120) {
    return e.badRequestError(
      'Não consegui extrair o texto da notícia desse link (a página pode exigir assinatura ou carregar o conteúdo por script). Tente outro link.',
    )
  }
  if (corpo.length > 8000) {
    corpo = corpo.substring(0, 8000)
    const corte = corpo.lastIndexOf(' ')
    if (corte > 4000) corpo = corpo.substring(0, corte)
  }

  // Fonte: o domínio do link (é o que a fila mostra no cabeçalho do card).
  const mHost = link.match(/^https?:\/\/([^/?#]+)/i)
  const fonte = mHost ? String(mHost[1]).replace(/^www\./i, '') : 'link'

  const rec = new Record($app.findCollectionByNameOrId('noticias'))
  rec.set('cliente', clienteId)
  rec.set('titulo', titulo.substring(0, 300))
  rec.set('fonte', fonte)
  rec.set('url', link)
  rec.set('resumo', corpo.substring(0, 900))
  // Sem termo: a notícia veio do usuário, não do casamento de termos.
  rec.set('relevancia', 'media')
  rec.set('virou_conteudo', false)
  rec.set('data_publicacao', new Date().toISOString())
  try {
    $app.save(rec)
  } catch (err) {
    return e.badRequestError(
      'Não consegui gravar a notícia (' + String(err).substring(0, 100) + ').',
    )
  }

  return e.json(200, {
    ok: true,
    noticia_id: rec.id,
    titulo: titulo,
    fonte: fonte,
    reutilizada: false,
    mensagem: 'Notícia lida do link. Gerando um criativo de cada tipo…',
  })
})
