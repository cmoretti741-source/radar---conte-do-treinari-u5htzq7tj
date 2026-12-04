// CAPTURA NO CLIQUE (04/12) — POST /backend/v1/captura/noticias
//
// Os botões soberanos "Disparar agora" e "Gerar um de cada" devem buscar
// notícias novas nas fontes no momento do clique, ANTES de gerar — mesmo com
// a captura agendada PAUSADA (ordem do Carlos em 01/12, que NÃO é reativada
// aqui: nenhum cron é mexido por este arquivo).
//
// É a MESMA rotina de captura que vive dentro do motor (/backend/v1/disparar):
// percorre as fontes ativas do cliente, lê o RSS, casa com os termos ativos e
// grava as notícias novas na coleção `noticias` — que alimenta a fila de
// aprovação do painel. Não pode importar de outro hook (o JSVM não permite),
// então a lógica é a mesma, escrita aqui.
//
// Autenticação igual às rotas de teste: exige sessão do painel. Sem CRON_KEY:
// este endpoint é chamado pela tela, nunca pelo agendador.
routerAdd('POST', '/backend/v1/captura/noticias', (e) => {
  if (!(e.auth && e.auth.id)) return e.unauthorizedError('Precisa estar autenticado.')

  const cab = e.requestInfo().body || {}
  const clienteId = String(cab.cliente || '')
  if (!clienteId) return e.badRequestError('Informe o cliente.')

  function semAcento(s) {
    const mapa = {
      á: 'a',
      à: 'a',
      ã: 'a',
      â: 'a',
      ä: 'a',
      é: 'e',
      è: 'e',
      ê: 'e',
      ë: 'e',
      í: 'i',
      ì: 'i',
      î: 'i',
      ï: 'i',
      ó: 'o',
      ò: 'o',
      õ: 'o',
      ô: 'o',
      ö: 'o',
      ú: 'u',
      ù: 'u',
      û: 'u',
      ü: 'u',
      ç: 'c',
      ñ: 'n',
    }
    let saida = ''
    const baixo = String(s).toLowerCase()
    for (let i = 0; i < baixo.length; i++) {
      const c = baixo.charAt(i)
      saida += mapa[c] !== undefined ? mapa[c] : c
    }
    return saida
  }
  function esc(s) {
    return String(s || '').replace(/'/g, "\\'")
  }

  // Casamento de termo: MESMA regra do motor (termo composto casa quando
  // todas as palavras significativas aparecem no item; termo curto exige
  // espaço antes e depois; número tolera "5 x 2").
  function casaTermo(raiz, alvo) {
    const r = String(raiz || '').trim()
    if (r === '') return false
    const a = String(alvo || '')
    if (r.indexOf(' ') < 0) {
      const e2 = r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      if (r.length <= 3) {
        return new RegExp('(^|\\s)' + e2 + '(\\s|$)', 'i').test(a)
      }
      return new RegExp('\\b' + e2, 'i').test(a)
    }
    const ligacao = { de: 1, da: 1, do: 1, das: 1, dos: 1, e: 1, para: 1, com: 1, a: 1, o: 1 }
    const partes = r.split(/\s+/).filter(function (p) {
      return p.length >= 3 && !ligacao[p]
    })
    if (partes.length === 0) return false
    for (let i = 0; i < partes.length; i++) {
      const p = partes[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      if (!new RegExp('\\b' + p, 'i').test(a)) return false
    }
    return true
  }

  const fontes = $app.findRecordsByFilter(
    'fontes',
    "cliente = '" + clienteId + "' && ativo = true",
    '',
    0,
    0,
  )
  const termos = $app.findRecordsByFilter(
    'termos',
    "cliente = '" + clienteId + "' && ativo = true",
    '',
    0,
    0,
  )

  if (fontes.length === 0) {
    return e.json(200, {
      ok: false,
      gravadas: [],
      funil: [],
      fontes_com_erro: [],
      mensagem: 'Nenhuma fonte ativa. Ligue pelo menos uma fonte na Configuração.',
    })
  }
  if (termos.length === 0) {
    return e.json(200, {
      ok: false,
      gravadas: [],
      funil: [],
      fontes_com_erro: [],
      mensagem: 'Nenhum termo ativo. Ligue pelo menos um termo na Configuração.',
    })
  }

  const agora = new Date().toISOString()
  const gravadas = []
  const funil = []
  const fontesComErro = []

  for (let f = 0; f < fontes.length; f++) {
    const fonte = fontes[f]
    let res
    try {
      res = $http.send({
        url: fonte.getString('url'),
        method: 'GET',
        timeout: 45,
        headers: { 'User-Agent': 'Radar/1.0 (+treinari)' },
      })
    } catch (err) {
      fonte.set('ultimo_status', 'erro')
      fonte.set('leituras_em_erro', fonte.getInt('leituras_em_erro') + 1)
      fonte.set('ultima_leitura', agora)
      try {
        $app.save(fonte)
      } catch (_) {}
      fontesComErro.push(fonte.getString('nome'))
      continue
    }

    if (res.statusCode !== 200) {
      fonte.set('ultimo_status', 'erro')
      fonte.set('leituras_em_erro', fonte.getInt('leituras_em_erro') + 1)
      fonte.set('ultima_leitura', agora)
      try {
        $app.save(fonte)
      } catch (_) {}
      fontesComErro.push(fonte.getString('nome'))
      continue
    }

    fonte.set('ultimo_status', 'ok')
    fonte.set('leituras_em_erro', 0)
    fonte.set('ultima_leitura', agora)
    try {
      $app.save(fonte)
    } catch (_) {}

    let xml = ''
    try {
      xml = String(new TextDecoder().decode(new Uint8Array(res.body)))
    } catch (_) {
      xml = ''
    }

    const itens = []
    const blocos = xml.split(/<item[\s>]/i)
    for (let b = 1; b < blocos.length; b++) {
      const bloco = blocos[b]
      function pega(tag) {
        const m = bloco.match(new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>', 'i'))
        if (!m) return ''
        return String(m[1])
          .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
          .replace(/<[^>]+>/g, '')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/&nbsp;/g, ' ')
          .trim()
      }
      const titulo = pega('title')
      const link = pega('link')
      if (titulo === '' || link === '') continue
      itens.push({
        titulo: titulo,
        link: link,
        data: pega('pubDate'),
        resumo: pega('description').substring(0, 900),
        fonte: fonte.getString('nome'),
      })
    }

    let casou = 0
    for (let i = 0; i < itens.length; i++) {
      const it = itens[i]
      const alvo = semAcento(it.titulo + ' ' + it.resumo)
      let bateu = false
      let termoIdUsado = ''
      for (let t = 0; t < termos.length && !bateu; t++) {
        const termo = termos[t]
        const nome = String(termo.getString('nome') || '')
        const bases = [nome]
        try {
          const sin = JSON.parse(String(termo.get('sinonimos') || '[]'))
          if (sin && sin.length) {
            for (let s = 0; s < sin.length; s++) bases.push(String(sin[s]))
          }
        } catch (_) {}
        for (let s = 0; s < bases.length; s++) {
          const raiz = semAcento(bases[s])
          if (raiz.length < 3) continue
          if (casaTermo(raiz, alvo)) {
            bateu = true
            termoIdUsado = termo.id
            break
          }
        }
      }
      if (!bateu) continue

      let existe = []
      try {
        existe = $app.findRecordsByFilter(
          'noticias',
          "cliente = '" + clienteId + "' && url = '" + esc(it.link) + "'",
          '',
          1,
          0,
        )
      } catch (_) {
        existe = []
      }
      if (existe.length > 0) continue

      const rec = new Record($app.findCollectionByNameOrId('noticias'))
      rec.set('cliente', clienteId)
      rec.set('titulo', it.titulo.substring(0, 300))
      rec.set('fonte', it.fonte)
      rec.set('url', it.link)
      rec.set('resumo', it.resumo)
      if (termoIdUsado !== '') rec.set('termo', termoIdUsado)
      rec.set('relevancia', 'media')
      rec.set('virou_conteudo', false)
      if (it.data) {
        const d = new Date(it.data)
        if (!isNaN(d.getTime())) rec.set('data_publicacao', d.toISOString())
      }
      try {
        $app.save(rec)
        gravadas.push({
          id: rec.id,
          titulo: it.titulo,
          resumo: it.resumo,
          fonte: it.fonte,
          url: it.link,
        })
        casou++
      } catch (_) {}
    }
    funil.push({ fonte: fonte.getString('nome'), itens: itens.length, casaram: casou })
  }

  return e.json(200, {
    ok: true,
    total: gravadas.length,
    gravadas: gravadas,
    funil: funil,
    fontes_com_erro: fontesComErro,
    mensagem:
      gravadas.length > 0
        ? gravadas.length + ' notícia(s) nova(s) gravada(s) das fontes.'
        : 'Nenhuma notícia nova casou com os termos.',
  })
})
