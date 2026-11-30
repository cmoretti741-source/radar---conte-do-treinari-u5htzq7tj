// Motor de um disparo: le fontes ativas, filtra por termos ativos, gera uma
// variante por canal ativo. NUNCA publica. Sempre registra o que fez.
//
// CALENDARIO MANDA (correcao de 30/11): o formato e o pilar vem do calendario
// de publicacao do cliente. Sem isso o motor gerava carrossel, artigo e
// estatico em quatro canais mesmo com so a segunda-feira ligada.
//
// Direito autoral: o modelo recebe titulo e resumo, nunca o corpo da materia.
// Todo o codigo vive DENTRO do callback (o JSVM roda o handler em outro VM).
routerAdd('POST', '/backend/v1/disparar', (e) => {
  const cab = e.requestInfo().body || {}
  let chaveCron = ''
  try {
    chaveCron = String($secrets.get('CRON_KEY') || '')
  } catch (_) {
    chaveCron = ''
  }
  const recebida = String(cab.chave || e.request.header.get('X-Radar-Key') || '')
  if (!chaveCron || recebida !== chaveCron) {
    return e.unauthorizedError('Chave invalida.')
  }

  let clienteId = String(cab.cliente || '')
  if (clienteId === '') {
    try {
      clienteId = $app.findFirstRecordByFilter('clientes', "tipo = 'proprio'").id
    } catch (_) {
      return e.json(200, { ok: false, motivo: 'sem_cliente', mensagem: 'Nenhum cliente proprio.' })
    }
  }

  const agora = new Date().toISOString()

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
  function chave(s) {
    return semAcento(String(s || '')).replace(/[^a-z0-9]/g, '')
  }
  function esc(s) {
    return String(s || '').replace(/'/g, "\\'")
  }

  // ---------------------------------------------------------------- fontes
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
  const canais = $app.findRecordsByFilter(
    'canais',
    "cliente = '" + clienteId + "' && ativo = true",
    '',
    0,
    0,
  )

  if (fontes.length === 0) {
    return e.json(200, { ok: false, motivo: 'sem_fonte', mensagem: 'Nenhuma fonte ativa.' })
  }
  if (termos.length === 0) {
    return e.json(200, { ok: false, motivo: 'sem_termo', mensagem: 'Nenhum termo ativo.' })
  }
  if (canais.length === 0) {
    return e.json(200, { ok: false, motivo: 'sem_canal', mensagem: 'Nenhum canal ativo.' })
  }

  // ---------------------------------------------------------------- marca
  let marca = null
  try {
    const marcasReg = $app.findRecordsByFilter('marcas', "cliente = '" + clienteId + "'", '', 1, 0)
    if (marcasReg.length > 0) marca = marcasReg[0]
  } catch (_) {
    marca = null
  }

  let regras = ''
  try {
    const regrasRec = $app.findRecordsByFilter('regras_engajamento', '', '', 1, 0)
    if (regrasRec.length > 0) regras = String(regrasRec[0].get('conteudo') || '')
  } catch (_) {
    regras = ''
  }

  // ------------------------------------------------- tipos e skills
  const tiposCriativo = $app.findRecordsByFilter('tipos_criativo', 'ativo = true', '', 0, 0)
  function chaveTipo(s) {
    return semAcento(String(s || '')).replace(/[^a-z0-9]/g, '')
  }
  function acharTipo(formato) {
    const alvo = chaveTipo(formato)
    if (alvo === '') return null
    const alvos = alvo === 'reel' ? ['reel', 'reels'] : [alvo]
    for (let i = 0; i < tiposCriativo.length; i++) {
      const nome = chaveTipo(tiposCriativo[i].getString('nome'))
      for (let j = 0; j < alvos.length; j++) {
        const c = alvos[j]
        if (nome === c || nome.indexOf(c) === 0 || c.indexOf(nome) === 0) {
          return tiposCriativo[i]
        }
      }
    }
    return null
  }
  function tipoPorFormato(formato) {
    const t = acharTipo(formato)
    return t ? t.id : ''
  }
  function montagemDoTipo(formato) {
    const t = acharTipo(formato)
    if (!t) return ''
    return String(t.getString('instrucao_montagem') || '')
  }
  function skillDoTipo(formato) {
    const t = acharTipo(formato)
    if (!t) return ''
    return String(t.getString('skill') || '')
  }

  // ---------------------------------------------------------------- leitura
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

    // Extrai itens do RSS sem parser: título, link, data e descrição.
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

    // Filtra pelos termos ativos, casando variações (acento, plural).
    let casou = 0
    for (let i = 0; i < itens.length; i++) {
      const it = itens[i]
      const alvo = semAcento(it.titulo + ' ' + it.resumo)
      let bateu = false
      let termoUsado = ''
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
          const re = new RegExp('\\b' + raiz.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
          if (re.test(alvo)) {
            bateu = true
            termoUsado = nome
            break
          }
        }
      }
      if (!bateu) continue

      // Já existe? Não duplica.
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
      rec.set('termo', termoUsado)
      rec.set('relevancia', 'media')
      rec.set('virou_conteudo', false)
      // data_publicacao é opcional: se não parsear, deixa vazio em vez de mentir.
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

  if (gravadas.length === 0) {
    const disparo = new Record($app.findCollectionByNameOrId('disparos'))
    disparo.set('cliente', clienteId)
    disparo.set('quando', agora)
    disparo.set('noticias', 0)
    disparo.set('variantes', 0)
    disparo.set('origem', 'agendador')
    disparo.set('observacao', 'Nenhuma noticia nova casou com os termos.')
    try {
      $app.save(disparo)
    } catch (_) {}
    return e.json(200, {
      ok: true,
      noticias: 0,
      variantes: 0,
      funil: funil,
      fontes_com_erro: fontesComErro,
      mensagem: 'Nenhuma noticia nova.',
    })
  }

  // ------------------------------------------------------------- geracao
  // FORMATO E PILAR DO DIA vem do calendario (correcao de 30/11).
  // Sem eles, cai na tabela padrao por rede social logo abaixo.
  let formatoDoDia = String(cab.formato_do_dia || '')
  let pilarDoDia = String(cab.pilar_do_dia || '')

  const TETO_IA = Math.max(8, canais.length * 3)
  let chamadas = 0
  let geradas = 0
  const erros = []

  const porRede = {
    instagram: { angulo: 'opiniao', publico: 'dono_industria', formato: 'carrossel' },
    linkedin: { angulo: 'autoridade', publico: 'gestor_operacoes', formato: 'artigo' },
    facebook: { angulo: 'prova', publico: 'dono_industria', formato: 'estatico' },
    youtube: { angulo: 'opiniao', publico: 'dono_industria', formato: 'artigo' },
  }

  // O calendario vence: se veio formato, ele vale em TODOS os canais.
  const PILAR_PARA_ANGULO = { prova: 'prova', objecao: 'objecao', autoridade: 'autoridade' }
  if (formatoDoDia !== '' || pilarDoDia !== '') {
    const redes = Object.keys(porRede)
    for (let i = 0; i < redes.length; i++) {
      const r = porRede[redes[i]]
      if (formatoDoDia !== '') r.formato = formatoDoDia
      if (pilarDoDia !== '' && PILAR_PARA_ANGULO[pilarDoDia]) {
        r.angulo = PILAR_PARA_ANGULO[pilarDoDia]
      }
    }
  }

  const objecaoPorAngulo = {
    objecao: 'reduzir custo e so cortar gente',
    autoridade: 'nao tenho tempo para medir, preciso decidir agora',
    prova: 'ja tentei reduzir custo e o ganho nao se sustentou',
    opiniao: 'o mercado esta ruim, nao e hora de mexer em nada',
  }
  const tagsPorRede = {
    instagram: '#custos #industria #lean #gestao',
    linkedin: '#custos #industria',
    facebook: '#industria #custos',
    youtube: '#industria',
  }

  const porNoticia = canais.length
  const noticiasQueCabem = Math.floor(TETO_IA / porNoticia)
  let noticiasDeFora = 0
  if (gravadas.length > noticiasQueCabem) {
    noticiasDeFora = gravadas.length - noticiasQueCabem
    erros.push(
      'Custo: cabem ' +
        noticiasQueCabem +
        ' noticia(s) inteira(s) por rodada (' +
        TETO_IA +
        ' chamadas / ' +
        porNoticia +
        ' canais). ' +
        noticiasDeFora +
        ' ficaram para a proxima — nenhuma saiu pela metade.',
    )
  }

  const disparo = new Record($app.findCollectionByNameOrId('disparos'))
  disparo.set('cliente', clienteId)
  disparo.set('quando', agora)
  disparo.set('noticias', gravadas.length)
  disparo.set('variantes', 0)
  disparo.set('origem', String(cab.origem || 'agendador'))
  try {
    $app.save(disparo)
  } catch (_) {}

  const doDia = gravadas.slice(0, noticiasQueCabem)

  for (let n = 0; n < doDia.length; n++) {
    const noticia = doDia[n]
    for (let c = 0; c < canais.length; c++) {
      if (chamadas >= TETO_IA) break
      const canal = canais[c]
      const rede = String(canal.getString('tipo_rede') || 'instagram').toLowerCase()
      const escolha = porRede[rede] || porRede.instagram

      // ---------- prompt (titulo + resumo; nunca o corpo da materia)
      const sistema =
        'Voce escreve para a marca ' +
        (marca ? marca.getString('nome') : 'Treinari') +
        '. ' +
        (marca ? String(marca.getString('tom') || '') : '') +
        ' Regras: ' +
        regras +
        ' ' +
        (skillDoTipo(escolha.formato)
          ? 'Formato ' + escolha.formato + ': ' + skillDoTipo(escolha.formato)
          : '')

      const pedido =
        'NOTICIA\nTitulo: ' +
        noticia.titulo +
        '\nFonte: ' +
        noticia.fonte +
        '\nResumo: ' +
        noticia.resumo +
        '\n\nTAREFA\n' +
        'Angulo: ' +
        escolha.angulo +
        '\nObjecao a tratar: ' +
        (objecaoPorAngulo[escolha.angulo] || '') +
        '\nPublico: ' +
        escolha.publico +
        '\nCanal: ' +
        canal.getString('nome') +
        '\nVoz: ' +
        (canal.getString('voz') === 'nos' ? 'nos (empresa)' : 'eu (pessoa)') +
        '\n\nResponda em JSON: {"gancho":"...","texto":"...","hashtags":"..."}'

      let texto = ''
      let gancho = ''
      let hashtags = tagsPorRede[rede] || ''
      let gerou = false

      try {
        const ai = $ai.chat({
          messages: [
            { role: 'system', content: sistema },
            { role: 'user', content: pedido },
          ],
          model: 'fast',
        })
        const bruto = String(ai.content || '')
        chamadas++
        const m = bruto.match(/\{[\s\S]*\}/)
        if (m) {
          const j = JSON.parse(m[0])
          gancho = String(j.gancho || '').substring(0, 200)
          texto = String(j.texto || '')
          if (j.hashtags) hashtags = String(j.hashtags)
          gerou = gancho !== '' && texto !== ''
        }
      } catch (err) {
        erros.push(
          noticia.fonte + ' / ' + canal.getString('nome') + ': ' + String(err).substring(0, 120),
        )
        continue
      }

      if (!gerou) {
        erros.push(
          noticia.fonte + ' / ' + canal.getString('nome') + ': a IA nao devolveu JSON utilizavel.',
        )
        continue
      }

      const variante = new Record($app.findCollectionByNameOrId('variantes'))
      variante.set('noticia', noticia.id)
      variante.set('canal', canal.id)
      variante.set('voz', canal.getString('voz') === 'nos' ? 'nos' : 'eu')
      variante.set('angulo', escolha.angulo)
      variante.set('publico', escolha.publico)
      variante.set('objecao', objecaoPorAngulo[escolha.angulo] || '')
      variante.set('gancho', gancho)
      variante.set('texto', texto)
      variante.set('hashtags', hashtags)
      variante.set('formato', escolha.formato)
      variante.set('status', 'rascunho')
      variante.set('texto_gerado_original', texto)
      variante.set('disparo_id', disparo.id)
      const tipoId = tipoPorFormato(escolha.formato)
      if (tipoId !== '') variante.set('tipo_criativo', tipoId)
      try {
        $app.save(variante)
        noticia.virou_conteudo = true
        geradas++
      } catch (err) {
        erros.push('salvar variante: ' + String(err).substring(0, 120))
      }
    }
  }

  try {
    const noticiaRec = $app.findRecordById('noticias', doDia[0].id)
    noticiaRec.set('virou_conteudo', true)
    $app.save(noticiaRec)
  } catch (_) {}

  try {
    disparo.set('variantes', geradas)
    const nota = erros.length > 0 ? erros.join(' | ').substring(0, 900) : 'Sem erros.'
    disparo.set('observacao', nota)
    $app.save(disparo)
  } catch (_) {}

  return e.json(200, {
    ok: true,
    noticias: gravadas.length,
    variantes: geradas,
    chamadas_ia: chamadas,
    formato_usado: formatoDoDia || 'padrao por rede',
    pilar_usado: pilarDoDia || 'padrao por rede',
    erros: erros,
    fontes_com_erro: fontesComErro,
    funil: funil,
  })
})
