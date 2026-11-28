// Motor de um disparo: busca as fontes ativas, filtra pelos termos ativos e
// gera uma variante por canal ativo. Nunca publica. Sempre grava o que fez.
//
// Custo: uma chamada de IA por variante gerada. Por isso o teto por disparo —
// o gasto fica previsivel mesmo com muitas noticias novas.
//
// Regra de direito autoral (R-15/R-16 da spec): o modelo recebe titulo e resumo
// da materia, NUNCA o corpo. Nao e para reescrever a materia: e para escrever
// sobre o fato.
//
// IMPORTANTE: todo o codigo vive DENTRO do callback. O JSVM do PocketBase executa
// o handler em outro pool de VM, entao funcao declarada no topo do arquivo
// existe na hora de registrar e nao existe na hora de rodar.
routerAdd('POST', '/backend/v1/disparar', (e) => {
  const body = e.requestInfo().body || {}
  const clienteId = String(body.cliente || '')

  if (!clienteId) return e.badRequestError('Informe o cliente.')

  try {
    $app.findRecordById('clientes', clienteId)
  } catch (_) {
    return e.notFoundError('Cliente nao encontrado.')
  }

  // ---------- helpers inline ----------
  function pegarTag(bloco, tag) {
    const re = new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>', 'i')
    const m = bloco.match(re)
    if (!m) return ''
    let v = m[1]
    v = v.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    v = v.replace(/<[^>]+>/g, ' ')
    v = v.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    v = v
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&nbsp;/g, ' ')
    return v.replace(/\s+/g, ' ').trim()
  }

  function extrairItens(xml) {
    const itens = []
    const blocos = xml.split(/<item[\s>]/i)
    for (let i = 1; i < blocos.length; i++) {
      const b = blocos[i]
      itens.push({
        titulo: pegarTag(b, 'title'),
        link: pegarTag(b, 'link'),
        data: pegarTag(b, 'pubDate'),
        resumo: pegarTag(b, 'description'),
      })
    }
    if (itens.length === 0) {
      const entradas = xml.split(/<entry[\s>]/i)
      for (let i = 1; i < entradas.length; i++) {
        const b = entradas[i]
        const lm = b.match(/<link[^>]*href="([^"]+)"/i)
        itens.push({
          titulo: pegarTag(b, 'title'),
          link: lm ? lm[1] : '',
          data: pegarTag(b, 'published') || pegarTag(b, 'updated'),
          resumo: pegarTag(b, 'summary'),
        })
      }
    }
    return itens
  }

  // Compara sem acento e sem caixa: "preco do aco plano" precisa casar com
  // "preço do aço plano" na materia. Sem isso o termo nunca acha nada — e o
  // silencio parece "nao tem noticia", que e pior que erro.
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

  function casarTermo(texto, listaTermos) {
    const alvo = semAcento(texto)
    for (let i = 0; i < listaTermos.length; i++) {
      // Palavra de ligacao nao pode ser exigencia: "piso DO frete" nao deve
      // depender de o texto ter "do" perto.
      const partes = semAcento(listaTermos[i].nome)
        .split(/\s+/)
        .filter(function (p) {
          return p.length > 2 && ['dos', 'das', 'com', 'para', 'por'].indexOf(p) < 0
        })
      if (partes.length === 0) continue
      let todos = true
      for (let p = 0; p < partes.length; p++) {
        if (alvo.indexOf(partes[p]) < 0) {
          todos = false
          break
        }
      }
      if (todos) return listaTermos[i]
    }
    return null
  }

  function limpar(s) {
    return s
      .replace(/^```[a-z]*\s*/i, '')
      .replace(/```\s*$/i, '')
      .trim()
  }

  function separarGancho(texto) {
    const linhas = texto
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean)
    if (linhas.length <= 1) return { gancho: texto.slice(0, 150), corpo: texto }
    return { gancho: linhas[0], corpo: linhas.slice(1).join('\n\n') }
  }

  // ---------- 1. Fontes / termos / canais ativos ----------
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
    'prioridade',
    0,
    0,
  )
  const canais = $app.findRecordsByFilter(
    'canais',
    "cliente = '" + clienteId + "' && ativo = true",
    'nome',
    0,
    0,
  )

  if (fontes.length === 0) {
    return e.json(200, {
      ok: false,
      motivo: 'sem_fonte',
      mensagem: 'Nenhuma fonte ativa. Ligue pelo menos uma na Configuracao.',
      noticias: 0,
      variantes: 0,
    })
  }
  if (termos.length === 0) {
    return e.json(200, {
      ok: false,
      motivo: 'sem_termo',
      mensagem: 'Nenhum termo ativo. Sem termo, toda noticia passaria — entao nada passa.',
      noticias: 0,
      variantes: 0,
    })
  }
  if (canais.length === 0) {
    return e.json(200, {
      ok: false,
      motivo: 'sem_canal',
      mensagem: 'Nenhum canal ativo. Ligue pelo menos um na Configuracao.',
      noticias: 0,
      variantes: 0,
    })
  }

  const listaTermos = []
  for (let i = 0; i < termos.length; i++) {
    listaTermos.push({ id: termos[i].id, nome: termos[i].getString('nome') })
  }

  // ---------- 2. Base de marca e regras ----------
  const marcasReg = $app.findRecordsByFilter('marcas', "cliente = '" + clienteId + "'", '', 0, 0)
  const mapaMarca = {}
  for (let i = 0; i < marcasReg.length; i++) {
    const m = marcasReg[i]
    mapaMarca[m.getString('voz')] = {
      posicionamento: m.getString('posicionamento'),
      tom: m.getString('tom'),
      pilares: m.getString('pilares'),
      o_que_nao_dizer: m.getString('o_que_nao_dizer'),
      publico: m.getString('publico'),
    }
  }

  const regras = $app.findRecordsByFilter('regras_engajamento', '', '', 0, 0)
  const mapaRegra = {}
  for (let i = 0; i < regras.length; i++) {
    mapaRegra[regras[i].getString('tipo_rede')] = {
      limite: regras[i].getInt('limite_caracteres'),
      ganchoAte: regras[i].getInt('gancho_ate'),
      maxHashtags: regras[i].getInt('max_hashtags'),
      cta: regras[i].getBool('cta_obrigatorio'),
    }
  }

  // ---------- 3. Buscar as fontes ----------
  const desde = new Date()
  desde.setDate(desde.getDate() - 3)
  const novos = []
  const fontesComErro = []

  for (let f = 0; f < fontes.length; f++) {
    const fonte = fontes[f]
    let texto = ''
    let deu = true
    try {
      const res = $http.send({
        url: fonte.getString('url'),
        method: 'GET',
        timeout: 25,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RadarTreinari/1.0)' },
      })
      if (res.statusCode >= 200 && res.statusCode < 300) {
        // res.body chega como array de bytes (nao ArrayBuffer): converter e
        // obrigatorio. TextDecoder direto no array lanca TypeError.
        texto = new TextDecoder().decode(new Uint8Array(res.body))
      } else {
        deu = false
      }
    } catch (err) {
      deu = false
    }

    const agora = new Date().toISOString()
    if (!deu) {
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

    const itens = extrairItens(texto)
    for (let i = 0; i < itens.length; i++) {
      const it = itens[i]
      if (!it.titulo || !it.link) continue

      const quando = new Date(it.data)
      if (!isNaN(quando.getTime()) && quando < desde) continue

      const alvo = casarTermo(it.titulo + ' ' + it.resumo, listaTermos)
      if (!alvo) continue

      let existe = true
      try {
        $app.findFirstRecordByFilter(
          'noticias',
          "cliente = '" + clienteId + "' && url = '" + it.link.replace(/'/g, "\\'") + "'",
        )
      } catch (_) {
        existe = false
      }
      if (existe) continue

      novos.push({
        titulo: it.titulo,
        fonte: fonte.getString('nome'),
        url: it.link,
        data: quando.getTime() ? quando.toISOString() : agora,
        resumo: it.resumo,
        termo: alvo.id,
      })
    }
  }

  // ---------- 4. Gravar noticias ----------
  const gravadas = []
  for (let i = 0; i < novos.length; i++) {
    const n = novos[i]
    const rec = new Record($app.findCollectionByNameOrId('noticias'))
    rec.set('cliente', clienteId)
    rec.set('titulo', n.titulo.slice(0, 400))
    rec.set('fonte', n.fonte)
    rec.set('url', n.url)
    rec.set('data_publicacao', n.data)
    rec.set('resumo', n.resumo.slice(0, 1200))
    rec.set('termo', n.termo)
    rec.set('relevancia', 'alta')
    rec.set('virou_conteudo', false)
    try {
      $app.save(rec)
      gravadas.push(rec)
    } catch (_) {}
  }

  // ---------- 5. Gerar variantes ----------
  const TETO_IA = 8
  let chamadas = 0
  let geradas = 0
  const erros = []

  const porRede = {
    instagram: { angulo: 'objecao', publico: 'dono_industria', formato: 'carrossel' },
    linkedin: { angulo: 'autoridade', publico: 'gestor_operacoes', formato: 'artigo' },
    facebook: { angulo: 'prova', publico: 'dono_industria', formato: 'estatico' },
    youtube: { angulo: 'opiniao', publico: 'dono_industria', formato: 'artigo' },
  }
  const objecaoPorAngulo = {
    objecao: 'reduzir custo e so cortar gente',
    autoridade: 'nao tenho tempo para medir, preciso decidir agora',
    prova: 'ja tentei reduzir custo e o ganho nao se sustentou',
    opiniao: 'o mercado esta ruim, nao e hora de mexer em nada',
  }
  const hashtagsPorRede = {
    instagram: '#custos #industria #lean #gestao',
    linkedin: '#custos #industria',
    facebook: '#industria #custos',
    youtube: '#industria',
  }

  for (let i = 0; i < gravadas.length; i++) {
    if (chamadas >= TETO_IA) {
      erros.push('Teto de geracao por disparo atingido (' + TETO_IA + ' chamadas).')
      break
    }
    const noticia = gravadas[i]
    const titulo = noticia.getString('titulo')
    const resumo = noticia.getString('resumo')
    const fonte = noticia.getString('fonte')

    for (let c = 0; c < canais.length; c++) {
      if (chamadas >= TETO_IA) break
      const canal = canais[c]
      const rede = canal.getString('tipo_rede')
      const voz = canal.getString('voz')
      const marca = mapaMarca[voz] || mapaMarca['eu'] || {}
      const regra = mapaRegra[rede] || {}
      const escolha = porRede[rede] || porRede.instagram

      const limite = regra.limite || 2200
      const ganchoAte = regra.ganchoAte || 125
      const maxTags = regra.maxHashtags || 5
      const objecao = objecaoPorAngulo[escolha.angulo] || ''

      const sistema =
        'Voce escreve conteudo para ' +
        (marca.posicionamento || 'uma consultoria de reducao de custo industrial') +
        '.\n' +
        'Tom: ' +
        (marca.tom || 'direto, com numero na frente, sem jargao de consultoria') +
        '\n' +
        'Publico: ' +
        (marca.publico || 'dono de industria metalurgica de pequeno e medio porte') +
        '\n' +
        'Pilares: ' +
        (marca.pilares || 'prova, objecao, autoridade') +
        '\n' +
        'Voz: ' +
        (voz === 'eu'
          ? 'primeira pessoa do singular, falando como o consultor.'
          : 'primeira pessoa do plural, falando em nome da empresa.') +
        '\n\nREGRAS QUE VOCE NAO PODE QUEBRAR:\n' +
        '1. Escreva sobre o FATO. Nunca copie nem parafraseie em sequencia o texto da materia. Nao invente numero que nao esteja nos dados recebidos.\n' +
        '2. Cite a fonte do dado no corpo do texto (ex.: "segundo a ' +
        fonte +
        '").\n' +
        '3. Nao cite nome de cliente. Nao prometa percentual de resultado. Nao fale mal de concorrente.\n' +
        (marca.o_que_nao_dizer ? '4. O que NAO dizer: ' + marca.o_que_nao_dizer + '\n' : '') +
        '\nFORMATO DA RESPOSTA: apenas o texto do post, em portugues do Brasil. ' +
        'A primeira linha e o gancho, com no maximo ' +
        ganchoAte +
        ' caracteres. ' +
        'Depois uma linha em branco e o corpo. ' +
        'No maximo ' +
        limite +
        ' caracteres no total. ' +
        'Maximo ' +
        maxTags +
        ' hashtags, no final. ' +
        (regra.cta ? 'Inclua uma chamada para acao clara no fim. ' : '') +
        'Angulo deste post: ' +
        escolha.angulo +
        '. ' +
        'Nao use markdown, nao use titulo, nao explique o que voce fez.'

      const usuario =
        'NOTICIA (dados, nao texto para copiar):\n' +
        'Titulo: ' +
        titulo +
        '\n' +
        'Fonte: ' +
        fonte +
        '\n' +
        'Resumo: ' +
        resumo +
        '\n\n' +
        'Escreva o post para ' +
        canal.getString('nome') +
        ' (' +
        rede +
        '), tratando a objecao: "' +
        objecao +
        '".'

      let conteudo = ''
      try {
        chamadas++
        const resposta = $ai.chat({
          model: 'fast',
          messages: [
            { role: 'system', content: sistema },
            { role: 'user', content: usuario },
          ],
        })
        if (resposta && resposta.choices && resposta.choices[0] && resposta.choices[0].message) {
          conteudo = String(resposta.choices[0].message.content || '')
        }
      } catch (err) {
        erros.push('IA falhou em "' + titulo.slice(0, 40) + '"')
        continue
      }

      const texto = limpar(conteudo)
      if (!texto || texto.length < 80) {
        erros.push('Geracao vazia em "' + titulo.slice(0, 40) + '"')
        continue
      }

      const partes = separarGancho(texto)

      const variante = new Record($app.findCollectionByNameOrId('variantes'))
      variante.set('noticia', noticia.id)
      variante.set('canal', canal.id)
      variante.set('voz', voz)
      variante.set('angulo', escolha.angulo)
      variante.set('publico', escolha.publico)
      variante.set('objecao', objecao)
      variante.set('gancho', partes.gancho.slice(0, 400))
      variante.set('texto', partes.corpo)
      variante.set('hashtags', hashtagsPorRede[rede] || '')
      variante.set('formato', escolha.formato)
      variante.set('status', 'rascunho')
      variante.set('texto_gerado_original', partes.corpo)
      variante.set('disparo_id', 'disparo-' + Date.now())

      try {
        $app.save(variante)
        geradas++
      } catch (_) {
        erros.push('Nao consegui gravar variante de ' + canal.getString('nome'))
      }
    }
  }

  // ---------- 6. Registrar o disparo ----------
  try {
    const d = new Record($app.findCollectionByNameOrId('disparos'))
    d.set('cliente', clienteId)
    d.set('executado_em', new Date().toISOString())
    d.set('noticias_novas', gravadas.length)
    d.set('variantes_geradas', geradas)
    d.set('resultado', erros.length === 0 ? 'ok' : geradas > 0 ? 'parcial' : 'erro')
    d.set(
      'mensagem',
      'chamadas IA: ' +
        chamadas +
        ' | fontes: ' +
        fontes.length +
        (erros.length > 0 ? ' | ' + erros.slice(0, 2).join('; ') : ''),
    )
    $app.save(d)
  } catch (_) {}

  return e.json(200, {
    ok: true,
    noticias: gravadas.length,
    variantes: geradas,
    chamadas_ia: chamadas,
    erros: erros,
    fontes_com_erro: fontesComErro,
  })
})
