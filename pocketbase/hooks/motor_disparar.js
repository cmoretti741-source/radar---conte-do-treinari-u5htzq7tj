// Motor de um disparo: busca as fontes ativas, filtra pelos termos ativos e
// gera uma variante por canal ativo. Nunca publica. Sempre grava o que fez.
//
// Custo: uma chamada de IA por variante gerada. Por isso o teto diario de
// noticias e o limite explicito de chamadas por disparo — o gasto fica previsivel.
//
// Regra de direito autoral (R-15/R-16 da spec): o modelo recebe titulo e resumo
// da materia, NUNCA o corpo. Nao e para reescrever a materia: e para escrever
// sobre o fato.
routerAdd('POST', '/backend/v1/disparar', (e) => {
  const body = e.requestInfo().body || {}
  const clienteId = String(body.cliente || '')

  if (!clienteId) return e.badRequestError('Informe o cliente.')

  let cliente
  try {
    cliente = $app.findRecordById('clientes', clienteId)
  } catch (_) {
    return e.notFoundError('Cliente nao encontrado.')
  }

  const ini = new Date().toISOString()
  const marcas = []

  // ---------- 1. Fontes ativas ----------
  const fontes = $app.findRecordsByFilter(
    'fontes',
    "cliente = '" + clienteId + "' && ativo = true",
    '',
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

  // ---------- 2. Termos ativos ----------
  const termos = $app.findRecordsByFilter(
    'termos',
    "cliente = '" + clienteId + "' && ativo = true",
    'prioridade',
    0,
    0,
  )
  const listaTermos = []
  for (let i = 0; i < termos.length; i++) {
    listaTermos.push({
      id: termos[i].id,
      nome: termos[i].getString('nome'),
      prioridade: termos[i].getInt('prioridade'),
    })
  }

  // ---------- 3. Canais ativos ----------
  const canais = $app.findRecordsByFilter(
    'canais',
    "cliente = '" + clienteId + "' && ativo = true",
    'nome',
    0,
    0,
  )
  if (canais.length === 0) {
    return e.json(200, {
      ok: false,
      motivo: 'sem_canal',
      mensagem: 'Nenhum canal ativo. Ligue pelo menos um na Configuracao.',
      noticias: 0,
      variantes: 0,
    })
  }

  // ---------- 4. Base de marca (voz) ----------
  const marcasReg = $app.findRecordsByFilter('marcas', "cliente = '" + clienteId + "'", '', 0, 0)
  const mapaMarca = {}
  for (let i = 0; i < marcasReg.length; i++) {
    const m = marcasReg[i]
    mapaMarca[m.getString('voz')] = {
      perfil: m.getString('perfil'),
      posicionamento: m.getString('posicionamento'),
      tom: m.getString('tom'),
      pilares: m.getString('pilares'),
      o_que_nao_dizer: m.getString('o_que_nao_dizer'),
      publico: m.getString('publico'),
      provas: m.getString('provas'),
    }
  }

  // ---------- 5. Regras por rede ----------
  const regras = $app.findRecordsByFilter('regras_engajamento', '', '', 0, 0)
  const mapaRegra = {}
  for (let i = 0; i < regras.length; i++) {
    mapaRegra[regras[i].getString('tipo_rede')] = {
      limite: regras[i].getInt('limite_caracteres'),
      ganchoAte: regras[i].getInt('gancho_ate'),
      maxHashtags: regras[i].getInt('max_hashtags'),
      cta: regras[i].getBool('cta_obrigatorio'),
      formatos: regras[i].getString('formatos_permitidos'),
    }
  }

  // ---------- 6. Buscar itens de cada fonte ----------
  const desde = new Date()
  desde.setDate(desde.getDate() - 3) // so o que e recente
  const novos = []

  for (let f = 0; f < fontes.length; f++) {
    const fonte = fontes[f]
    const url = fonte.getString('url')
    let texto = ''
    let statusFonte = 'ok'

    try {
      const res = $http.send({
        url: url,
        method: 'GET',
        timeout: 25,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RadarTreinari/1.0)' },
      })
      if (res.statusCode >= 200 && res.statusCode < 300) {
        texto = new TextDecoder().decode(res.body)
      } else {
        statusFonte = 'erro'
      }
    } catch (err) {
      statusFonte = 'erro'
    }

    const agora = new Date().toISOString()
    if (statusFonte === 'erro') {
      fonte.set('ultimo_status', 'erro')
      fonte.set('leituras_em_erro', fonte.getInt('leituras_em_erro') + 1)
      fonte.set('ultima_leitura', agora)
      $app.save(fonte)
      marcas.push(fonte.getString('nome') + ': nao respondeu')
      continue
    }

    fonte.set('ultimo_status', 'ok')
    fonte.set('leituras_em_erro', 0)
    fonte.set('ultima_leitura', agora)
    $app.save(fonte)

    const itens = extrairItens(texto)
    for (let i = 0; i < itens.length; i++) {
      const it = itens[i]
      if (!it.titulo || !it.link) continue

      const quando = new Date(it.data)
      if (!isNaN(quando.getTime()) && quando < desde) continue

      const alvo = casarTermo(it.titulo + ' ' + it.resumo, listaTermos)
      if (!alvo) continue

      // Já existe? (unique por cliente+url)
      try {
        $app.findFirstRecordByFilter(
          'noticias',
          "cliente = '" + clienteId + "' && url = '" + it.link.replace(/'/g, "\\'") + "'",
        )
        continue
      } catch (_) {
        /* nao existe: segue */
      }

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

  // ---------- 7. Gravar noticias ----------
  const noticiasGravadas = []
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
      noticiasGravadas.push(rec)
    } catch (_) {
      /* duplicata ou dado invalido: ignora uma, nao derruba o disparo */
    }
  }

  // ---------- 8. Gerar variantes (1 por canal ativo, por noticia) ----------
  let variantesGeradas = 0
  let chamadasIA = 0
  const TETO_IA = 8 // limite duro por disparo: o gasto nunca surpreende
  const erros = []

  for (let i = 0; i < noticiasGravadas.length; i++) {
    if (chamadasIA >= TETO_IA) {
      erros.push('Teto de geracao por disparo atingido (' + TETO_IA + ').')
      break
    }
    const noticia = noticiasGravadas[i]

    for (let c = 0; c < canais.length; c++) {
      if (chamadasIA >= TETO_IA) break
      const canal = canais[c]
      const voz = canal.getString('voz')
      const marca = mapaMarca[voz] || mapaMarca['eu'] || {}
      const regra = mapaRegra[canal.getString('tipo_rede')] || {}

      let pedido
      let resposta
      try {
        pedido = montarPrompt(noticia, canal, marca, regra)
        chamadasIA++
        resposta = $ai.chat({
          model: 'fast',
          messages: [
            { role: 'system', content: pedido.sistema },
            { role: 'user', content: pedido.usuario },
          ],
        })
      } catch (err) {
        erros.push('IA falhou em "' + noticia.getString('titulo').slice(0, 40) + '"')
        continue
      }

      const conteudo =
        resposta && resposta.choices && resposta.choices[0] && resposta.choices[0].message
          ? String(resposta.choices[0].message.content || '')
          : ''

      const texto = limparBloco(conteudo)
      if (!texto || texto.length < 80) {
        erros.push('Geracao vazia para "' + noticia.getString('titulo').slice(0, 40) + '"')
        continue
      }

      const partes = separarGancho(texto)

      const variante = new Record($app.findCollectionByNameOrId('variantes'))
      variante.set('noticia', noticia.id)
      variante.set('canal', canal.id)
      variante.set('voz', voz)
      variante.set('angulo', pedido.angulo)
      variante.set('publico', pedido.publico)
      variante.set('objecao', pedido.objecao)
      variante.set('gancho', partes.gancho.slice(0, 400))
      variante.set('texto', partes.corpo)
      variante.set('hashtags', pedido.hashtags)
      variante.set('formato', pedido.formato)
      variante.set('status', 'rascunho')
      variante.set('texto_gerado_original', partes.corpo)
      variante.set('disparo_id', ini)

      try {
        $app.save(variante)
        variantesGeradas++
      } catch (_) {
        erros.push('Nao consegui gravar a variante de ' + canal.getString('nome'))
      }
    }
  }

  // ---------- 9. Registrar o disparo ----------
  try {
    const d = new Record($app.findCollectionByNameOrId('disparos'))
    d.set('cliente', clienteId)
    d.set('executado_em', ini)
    d.set('noticias_novas', noticiasGravadas.length)
    d.set('variantes_geradas', variantesGeradas)
    d.set('resultado', erros.length === 0 ? 'ok' : variantesGeradas > 0 ? 'parcial' : 'erro')
    d.set(
      'mensagem',
      'chamadas IA: ' +
        chamadasIA +
        ' | fontes: ' +
        fontes.length +
        ' | ' +
        (erros.length > 0 ? erros.slice(0, 3).join('; ') : 'sem erro'),
    )
    $app.save(d)
  } catch (_) {
    /* registro do disparo nao pode derrubar a resposta */
  }

  return e.json(200, {
    ok: true,
    noticias: noticiasGravadas.length,
    variantes: variantesGeradas,
    chamadas_ia: chamadasIA,
    erros: erros,
    fontes_com_erro: marcas,
  })
})

// ---------- helpers (dentro do callback: escopo do VM) ----------
function escapar(s) {
  return s.replace(/'/g, "\\'")
}

function casarTermo(texto, listaTermos) {
  const alvo = texto.toLowerCase()
  for (let i = 0; i < listaTermos.length; i++) {
    const t = listaTermos[i].nome.toLowerCase()
    const partes = t.split(/\s+/).filter(Boolean)
    let todos = true
    for (let p = 0; p < partes.length; p++) {
      if (alvo.indexOf(partes[p]) < 0) {
        todos = false
        break
      }
    }
    if (todos && partes.length > 0) return listaTermos[i]
  }
  return null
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
      const linkMatch = b.match(/<link[^>]*href="([^"]+)"/i)
      itens.push({
        titulo: pegarTag(b, 'title'),
        link: linkMatch ? linkMatch[1] : '',
        data: pegarTag(b, 'published') || pegarTag(b, 'updated'),
        resumo: pegarTag(b, 'summary'),
      })
    }
  }
  return itens
}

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

function limparBloco(s) {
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
  if (linhas.length <= 1) {
    return { gancho: texto.slice(0, 150), corpo: texto }
  }
  const gancho = linhas[0]
  const corpo = linhas.slice(1).join('\n\n')
  return { gancho: gancho, corpo: corpo }
}

function montarPrompt(noticia, canal, marca, regra) {
  const titulo = noticia.getString('titulo')
  const resumo = noticia.getString('resumo')
  const fonte = noticia.getString('fonte')

  // Um angulo por canal, para as variantes nao serem a mesma coisa 4 vezes.
  const porRede = {
    instagram: { angulo: 'objecao', publico: 'dono_industria', formato: 'carrossel' },
    linkedin: { angulo: 'autoridade', publico: 'gestor_operacoes', formato: 'artigo' },
    facebook: { angulo: 'prova', publico: 'dono_industria', formato: 'estatico' },
    youtube: { angulo: 'opiniao', publico: 'dono_industria', formato: 'artigo' },
  }
  const escolha = porRede[canal.getString('tipo_rede')] || porRede.instagram

  const objecaoPorAngulo = {
    objecao: 'reduzir custo e so cortar gente',
    autoridade: 'nao tenho tempo para medir, preciso decidir agora',
    prova: 'ja tentei reduzir custo e o ganho nao se sustentou',
    opiniao: 'o mercado esta ruim, nao e hora de mexer em nada',
  }

  const limite = regra.limite || 2200
  const maxHashtags = regra.maxHashtags || 5

  const sistema =
    'Voce escreve conteudo para ' +
    (marca.posicionamento || 'uma consultoria de reducao de custo industrial') +
    '.\n' +
    'Tom: ' +
    (marca.tom || 'direto, com numero na frente, sem jargao de consultoria') +
    '.\n' +
    'Publico: ' +
    (marca.publico || 'dono de industria metalurgica de pequeno e medio porte') +
    '.\n' +
    'Pilares: ' +
    (marca.pilares || 'prova, objecao, autoridade') +
    '.\n' +
    'Voz: ' +
    (canal.getString('voz') === 'eu'
      ? 'primeira pessoa do singular. Fala como o consultor.'
      : 'primeira pessoa do plural. Fala em nome da empresa.') +
    '\n\n' +
    'REGRAS QUE VOCE NAO PODE QUEBRAR:\n' +
    '1. Escreva sobre o FATO. Nunca copie, parafraseie em sequencia nem reproduza o texto da materia. Nao invente numero que nao esteja nos dados recebidos.\n' +
    '2. Cite a fonte do dado no corpo do texto (ex.: "segundo a ' +
    fonte +
    '").\n' +
    '3. Nao cite nome de cliente. Nao prometa percentual de resultado. Nao fale mal de concorrente.\n' +
    (marca.o_que_nao_dizer ? '4. O que NAO dizer: ' + marca.o_que_nao_dizer + '\n' : '') +
    '\n' +
    'FORMATO DA RESPOSTA: apenas o texto do post, em portugues do Brasil. ' +
    'Primeira linha: o gancho, com no maximo ' +
    (regra.ganchoAte || 125) +
    ' caracteres. ' +
    'Depois uma linha em branco e o corpo. ' +
    'No maximo ' +
    limite +
    ' caracteres no total. ' +
    'Maximo ' +
    maxHashtags +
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
    canal.getString('tipo_rede') +
    '), tratando a objecao: "' +
    (objecaoPorAngulo[escolha.angulo] || '') +
    '".'

  const hashtagsBase = {
    instagram: '#custos #industria #lean #gestao',
    linkedin: '#custos #industria',
    facebook: '#industria #custos',
    youtube: '#industria',
  }

  return {
    sistema: sistema,
    usuario: usuario,
    angulo: escolha.angulo,
    publico: escolha.publico,
    formato: escolha.formato,
    objecao: objecaoPorAngulo[escolha.angulo] || '',
    hashtags: hashtagsBase[canal.getString('tipo_rede')] || '',
  }
}
