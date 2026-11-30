// BANCADA DE TESTE — pedido do Carlos em 30/11.
//
// Ele vai analisar UM criativo de cada tipo, aprovar, gerar e dar veredito.
// Para isso a fila precisa nascer limpa e com um card por tipo, apenas na
// conta ce.moretti — 12 cards (tipo x 2 contas) o obrigariam a pular metade.
//
// Protegida por chave própria (TESTE_KEY), não por login: quem chama é o
// agente pelo shell, e o navegador do Carlos não precisa saber disso.
//
// Rotas:
//   POST /backend/v1/teste/tipos        -> confere o cadastro dos tipos
//   POST /backend/v1/teste/limpar_tudo  -> apaga variantes, publicações e lotes
//   POST /backend/v1/teste/um_tipo      -> cria UM criativo do tipo pedido,
//                                          só na conta ce.moretti
//
// Nada aqui publica. R-19 do sistema: gera rascunho, nunca publica.

function chaveOk(e, corpo) {
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String((corpo && corpo.chave) || e.request.header.get('X-Teste-Key') || '')
  return esperada !== '' && recebida === esperada
}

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
  let out = ''
  const baixo = String(s || '').toLowerCase()
  for (let i = 0; i < baixo.length; i++) {
    const c = baixo.charAt(i)
    out += mapa[c] !== undefined ? mapa[c] : c
  }
  return out
}

function chave(s) {
  return semAcento(String(s || '')).replace(/[^a-z0-9]/g, '')
}

// Confere o cadastro: sem papeis não há montagem, e o card nasce quebrado.
routerAdd('POST', '/backend/v1/teste/tipos', (e) => {
  const corpo = e.requestInfo().body || {}
  if (!chaveOk(e, corpo)) return e.unauthorizedError('Chave invalida.')

  const tipos = $app.findRecordsByFilter('tipos_criativo', '', 'nome', 0, 0)
  const lista = []
  for (let i = 0; i < tipos.length; i++) {
    const t = tipos[i]
    lista.push({
      id: t.id,
      nome: t.getString('nome'),
      ativo: !!t.getBool('ativo'),
      saida: t.getString('saida'),
      papeis: t.getString('papeis'),
      papeis_com_imagem: t.getString('papeis_com_imagem'),
      tem_skill: String(t.getString('skill') || '').length > 0,
      tem_montagem: String(t.getString('instrucao_montagem') || '').length > 0,
    })
  }
  return e.json(200, { ok: true, total: lista.length, tipos: lista })
})

// Apaga a fila das áreas Gerar e Aprovar.
//
// Ordem importa: publicações primeiro (apontam para variante), depois
// variantes, depois os lotes de geração que sobraram sem item.
routerAdd('POST', '/backend/v1/teste/limpar_tudo', (e) => {
  const corpo = e.requestInfo().body || {}
  if (!chaveOk(e, corpo)) return e.unauthorizedError('Chave invalida.')

  const contagem = { publicacoes: 0, variantes: 0, geracoes: 0, disparos: 0, erros: [] }

  const pubs = $app.findRecordsByFilter('publicacoes', '', '', 5000, 0)
  for (let i = 0; i < pubs.length; i++) {
    try {
      $app.delete(pubs[i])
      contagem.publicacoes++
    } catch (err) {
      contagem.erros.push('publicacao ' + pubs[i].id + ': ' + String(err).substring(0, 80))
    }
  }

  const vars = $app.findRecordsByFilter('variantes', '', '', 5000, 0)
  for (let i = 0; i < vars.length; i++) {
    try {
      $app.delete(vars[i])
      contagem.variantes++
    } catch (err) {
      contagem.erros.push('variante ' + vars[i].id + ': ' + String(err).substring(0, 80))
    }
  }

  const ger = $app.findRecordsByFilter('geracoes', '', '', 5000, 0)
  for (let i = 0; i < ger.length; i++) {
    try {
      $app.delete(ger[i])
      contagem.geracoes++
    } catch (err) {
      contagem.erros.push('geracao ' + ger[i].id + ': ' + String(err).substring(0, 80))
    }
  }

  const dis = $app.findRecordsByFilter('disparos', '', '', 5000, 0)
  for (let i = 0; i < dis.length; i++) {
    try {
      $app.delete(dis[i])
      contagem.disparos++
    } catch (err) {
      contagem.erros.push('disparo ' + dis[i].id + ': ' + String(err).substring(0, 80))
    }
  }

  return e.json(200, {
    ok: contagem.erros.length === 0,
    apagados: contagem,
    mensagem:
      'Fila limpa: ' +
      contagem.variantes +
      ' variante(s), ' +
      contagem.publicacoes +
      ' publicação(ões), ' +
      contagem.geracoes +
      ' lote(s). Nenhuma notícia foi apagada.',
  })
})

// Cria UM criativo do tipo pedido, só na conta ce.moretti.
//
// O texto é escrito pela IA com a Skill e a montagem do próprio tipo — o mesmo
// caminho do motor — para o card não nascer com texto emprestado de outro tipo.
// Se a IA falhar, grava o card mesmo assim com texto vazio e avisa: melhor um
// card a menos de conteúdo do que a bancada inteira parada.
routerAdd('POST', '/backend/v1/teste/um_tipo', (e) => {
  const corpo = e.requestInfo().body || {}
  if (!chaveOk(e, corpo)) return e.unauthorizedError('Chave invalida.')

  const alvoNome = String(corpo.tipo || '').trim()
  if (alvoNome === '') return e.badRequestError('Informe o tipo.')
  const contaAlvo = String(corpo.conta || 'ce.moretti').trim()
  const marcaTeste = String(corpo.marca || 'teste-ce').trim()

  let clienteId = ''
  try {
    clienteId = $app.findFirstRecordByFilter('clientes', "tipo = 'proprio'").id
  } catch (_) {
    return e.json(200, { ok: false, mensagem: 'Nenhum cliente proprio cadastrado.' })
  }

  // Tipo pedido, entre os ativos.
  let tipo = null
  const tipos = $app.findRecordsByFilter('tipos_criativo', 'ativo = true', 'nome', 0, 0)
  for (let i = 0; i < tipos.length; i++) {
    if (chave(tipos[i].getString('nome')) === chave(alvoNome)) {
      tipo = tipos[i]
      break
    }
  }
  if (!tipo) {
    return e.json(200, {
      ok: false,
      mensagem: 'O tipo "' + alvoNome + '" nao esta ativo ou nao existe.',
      ativos: tipos.map(function (t) {
        return t.getString('nome')
      }),
    })
  }

  const papeis = String(tipo.getString('papeis') || '').trim()
  if (papeis === '') {
    return e.json(200, { ok: false, mensagem: 'O tipo "' + alvoNome + '" nao tem montagem.' })
  }

  // Notícia mais recente do cliente: o teste é da MONTAGEM, não da coleta.
  let noticia = null
  const ns = $app.findRecordsByFilter('noticias', "cliente = '" + clienteId + "'", '-created', 1, 0)
  if (ns.length > 0) noticia = ns[0]
  if (!noticia) {
    return e.json(200, { ok: false, mensagem: 'Nenhuma noticia cadastrada.' })
  }

  // Canais DA CONTA ce.moretti. O nome tem o padrão "<conta> - <rede>".
  const canais = $app.findRecordsByFilter(
    'canais',
    "cliente = '" + clienteId + "' && ativo = true",
    'nome',
    0,
    0,
  )
  const daConta = []
  for (let c = 0; c < canais.length; c++) {
    const nome = String(canais[c].getString('nome') || '')
    const corte = nome.indexOf(' - ')
    const conta = (corte > 0 ? nome.substring(0, corte) : nome).trim()
    if (chave(conta) === chave(contaAlvo)) daConta.push(canais[c])
  }
  if (daConta.length === 0) {
    return e.json(200, {
      ok: false,
      mensagem: 'Nenhum canal ativo da conta "' + contaAlvo + '".',
    })
  }

  // Canal representativo: o primeiro cuja rede casa com o tipo; senão o primeiro.
  const formaChave = chave(tipo.getString('nome'))
  let canal = daConta[0]
  for (let c = 0; c < daConta.length; c++) {
    const rede = chave(daConta[c].getString('tipo_rede'))
    if (rede === formaChave || (formaChave.indexOf('reel') === 0 && rede === 'reel')) {
      canal = daConta[c]
      break
    }
  }

  // Formato gravado na variante: precisa ser UM DOS VALORES do select.
  let formatoVar = 'carrossel'
  if (formaChave.indexOf('reel') === 0) formatoVar = 'reel'
  else if (formaChave.indexOf('estatico') === 0) formatoVar = 'estatico'
  else if (formaChave.indexOf('artigo') === 0 || formaChave.indexOf('texto') === 0)
    formatoVar = 'artigo'
  else if (formaChave.indexOf('carrossel') >= 0) formatoVar = 'carrossel'
  else if (formaChave.indexOf('filme') === 0) formatoVar = 'filme'
  else if (formaChave.indexOf('outdoor') === 0) formatoVar = 'outdoor'

  const porRede = {
    instagram: { angulo: 'opiniao', publico: 'dono_industria' },
    linkedin: { angulo: 'autoridade', publico: 'gestor_operacoes' },
    facebook: { angulo: 'prova', publico: 'dono_industria' },
    youtube: { angulo: 'opiniao', publico: 'dono_industria' },
  }
  const rede = String(canal.getString('tipo_rede') || 'instagram').toLowerCase()
  const escolha = porRede[rede] || porRede.instagram
  const voz = String(canal.getString('voz') || 'eu')

  const OBJ = {
    objecao: 'reduzir custo e so cortar gente',
    autoridade: 'nao tenho tempo para medir, preciso decidir agora',
    prova: 'ja tentei reduzir custo e o ganho nao se sustentou',
    opiniao: 'o mercado esta ruim, nao e hora de mexer em nada',
  }
  const objecao = OBJ[escolha.angulo] || OBJ.opiniao

  let marca = null
  try {
    const ms = $app.findRecordsByFilter('marcas', "voz = '" + voz + "'", '', 1, 0)
    if (ms.length > 0) marca = ms[0]
  } catch (_) {}

  let regras = ''
  try {
    const rr = $app.findRecordsByFilter('regras_engajamento', '', '', 1, 0)
    if (rr.length > 0) regras = String(rr[0].get('conteudo') || '')
  } catch (_) {}

  const skill = String(tipo.getString('skill') || '')
  const montagem = String(tipo.getString('instrucao_montagem') || '')

  const sistema =
    'Voce e redator de conteudo B2B sobre industria e custo operacional.\n' +
    'Marca: ' +
    (marca ? marca.getString('nome') : 'Treinari') +
    '\n' +
    'Tom: ' +
    (marca ? String(marca.getString('tom') || '') : '') +
    '\n' +
    'Regras: ' +
    regras +
    '\n' +
    'Formato pedido: ' +
    formatoVar +
    '\n' +
    (skill ? 'Skill do formato:\n' + skill + '\n' : '') +
    (montagem ? 'Montagem: ' + montagem + '\n' : '') +
    '\nResponda SO com JSON: {"gancho":"...","texto":"...","hashtags":"..."}'

  const pedido =
    'NOTICIA\nTitulo: ' +
    noticia.getString('titulo') +
    '\nFonte: ' +
    noticia.getString('fonte') +
    '\nResumo: ' +
    noticia.getString('resumo') +
    '\n\nANGULO: ' +
    escolha.angulo +
    '\nOBJECAO A TRATAR: ' +
    objecao +
    '\nPUBLICO: ' +
    escolha.publico +
    '\nVOZ: ' +
    (voz === 'nos' ? 'nos (empresa)' : 'eu (pessoa)') +
    '\n\nEscreva o texto DESTE tipo de criativo, respeitando a Skill acima. ' +
    'Nenhum numero que nao esteja na noticia. Nunca copie frase da materia.'

  let gancho = ''
  let texto = ''
  let hashtags = '#custos #industria'
  let erroIA = ''
  try {
    const ai = $ai.chat({
      messages: [
        { role: 'system', content: sistema },
        { role: 'user', content: pedido },
      ],
      model: 'fast',
    })
    const bruto = String(ai.content || '')
    const m = bruto.match(/\{[\s\S]*\}/)
    if (m) {
      const j = JSON.parse(m[0])
      gancho = String(j.gancho || '').substring(0, 400)
      texto = String(j.texto || '')
      if (j.hashtags) hashtags = String(j.hashtags)
    }
    if (gancho === '' || texto === '') erroIA = 'A IA devolveu JSON sem gancho ou sem texto.'
  } catch (err) {
    erroIA = String(err).substring(0, 160)
  }

  const v = new Record($app.findCollectionByNameOrId('variantes'))
  v.set('noticia', noticia.id)
  v.set('canal', canal.id)
  v.set('voz', voz === 'nos' ? 'nos' : 'eu')
  v.set('angulo', escolha.angulo)
  v.set('publico', escolha.publico)
  v.set('objecao', objecao)
  v.set('gancho', gancho)
  v.set('texto', texto)
  v.set('hashtags', hashtags)
  v.set('formato', formatoVar)
  v.set('tipo_criativo', tipo.id)
  v.set('status', 'rascunho')
  v.set('texto_gerado_original', texto)
  v.set('disparo_id', marcaTeste)

  try {
    $app.save(v)
  } catch (err) {
    return e.json(200, {
      ok: false,
      mensagem: 'Nao consegui gravar: ' + String(err).substring(0, 160),
    })
  }

  return e.json(200, {
    ok: true,
    id: v.id,
    tipo: tipo.getString('nome'),
    formato: formatoVar,
    conta: contaAlvo,
    canal: canal.getString('nome'),
    voz: voz,
    saida: tipo.getString('saida'),
    pecas: papeis.split(',').length,
    palavras_texto: texto.split(/\s+/).filter(function (p) {
      return p.length > 0
    }).length,
    gancho: gancho,
    erro_ia: erroIA,
    noticia: noticia.getString('titulo'),
  })
})
