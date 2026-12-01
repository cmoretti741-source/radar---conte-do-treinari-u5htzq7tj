// BANCADA DE TESTE — rotas de apoio para conferir o Radar sem abrir a tela.
//
// HISTÓRICO IMPORTANTE (02/12): este arquivo chegou a 75 mil caracteres e foi
// dividido em quatro (zz_bancada_a..d). As partes NÃO registraram as rotas —
// deram 404 todas. Voltou a ser um arquivo só, agora enxuto: só as rotas que
// eu realmente uso para conferir. O que faltar aqui eu crio na hora.
//
// REGRAS QUE NÃO SE REPETEM:
// 1. Nada de função no TOPO do arquivo. O JSVM do Skip executa o callback em
//    outro pool e não enxerga função de topo — as rotas não registram, sem
//    erro. Tudo dentro de cada handler.
// 2. Rota de teste NÃO tem cópia de lógica do motor. Cópia diverge, e quando
//    diverge o teste mente. Para testar o saneador, chamo o próprio motor em
//    modo "sanear".
// 3. Nada aqui publica. Gera e apaga rascunho, nunca publicação.
//
// Protegida por TESTE_KEY.

// Ajuda a checar o cadastro de tipos e o texto das skills.
routerAdd('POST', '/backend/v1/teste/tipos', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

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
      tem_skill: String(t.getString('skill') || '').length > 0,
      tem_montagem: String(t.getString('instrucao_montagem') || '').length > 0,
      skill: String(t.getString('skill') || ''),
    })
  }
  return e.json(200, { ok: true, total: lista.length, tipos: lista })
})

// A fila: o que existe em rascunho, com tipo, status e tamanho.
routerAdd('POST', '/backend/v1/teste/fila', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const vs = $app.findRecordsByFilter('variantes', '', '-created', 300, 0)
  const lista = []
  for (let i = 0; i < vs.length; i++) {
    const v = vs[i]
    let canalNome = ''
    let tipoNome = ''
    try {
      canalNome = $app.findRecordById('canais', v.getString('canal')).getString('nome')
    } catch (_) {}
    try {
      tipoNome = $app
        .findRecordById('tipos_criativo', v.getString('tipo_criativo'))
        .getString('nome')
    } catch (_) {}
    lista.push({
      id: v.id,
      tipo: tipoNome || v.getString('formato'),
      formato: v.getString('formato'),
      status: v.getString('status'),
      canal: canalNome,
      palavras: String(v.getString('texto') || '')
        .split(/\s+/)
        .filter(function (p) {
          return p.length > 0
        }).length,
    })
  }
  return e.json(200, { ok: true, total: lista.length, fila: lista })
})

// O texto completo de uma variante.
routerAdd('POST', '/backend/v1/teste/texto', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  try {
    const v = $app.findRecordById('variantes', String(corpo.id || ''))
    return e.json(200, {
      ok: true,
      id: v.id,
      status: v.getString('status'),
      gancho: v.getString('gancho'),
      texto: v.getString('texto'),
      hashtags: v.getString('hashtags'),
      formato: v.getString('formato'),
    })
  } catch (err) {
    return e.json(200, { ok: false, mensagem: 'Nao encontrei a variante.' })
  }
})

// Apaga UMA variante pelo id.
routerAdd('POST', '/backend/v1/teste/apagar', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const alvo = String(corpo.id || '')
  if (alvo === '') return e.badRequestError('Informe o id.')
  try {
    $app.delete($app.findRecordById('variantes', alvo))
    return e.json(200, { ok: true, apagado: alvo })
  } catch (err) {
    return e.json(200, { ok: false, mensagem: String(err).substring(0, 160) })
  }
})

// Grava um texto aprovado pelo Carlos, sem passar pela IA.
routerAdd('POST', '/backend/v1/teste/gravar', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  try {
    const v = $app.findRecordById('variantes', String(corpo.id || ''))
    if (corpo.texto) v.set('texto', String(corpo.texto))
    if (corpo.gancho) v.set('gancho', String(corpo.gancho))
    if (corpo.hashtags !== undefined) v.set('hashtags', String(corpo.hashtags))
    if (corpo.status) v.set('status', String(corpo.status))
    $app.save(v)
    return e.json(200, { ok: true, id: v.id, status: v.getString('status') })
  } catch (err) {
    return e.json(200, { ok: false, mensagem: String(err).substring(0, 200) })
  }
})

// Testa o saneador REAL do motor.
//
// NÃO há cópia das funções aqui: chama /backend/v1/disparar em modo "sanear",
// que roda as funções do próprio motor. Foi a correção do defeito que me fez
// testar uma versão e publicar outra.
routerAdd('POST', '/backend/v1/teste/sanear', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  let res
  try {
    res = $http.send({
      url: 'https://radar-conteudo-treinari-41232.shrd01.internal.goskip.dev/backend/v1/disparar',
      method: 'POST',
      timeout: 60,
      headers: { 'Content-Type': 'application/json', 'X-Radar-Key': esperada },
      body: JSON.stringify({
        chave: esperada,
        modo: 'sanear',
        texto: String(corpo.texto || ''),
        titulo: String(corpo.titulo || ''),
        resumo: String(corpo.resumo || ''),
      }),
    })
  } catch (err) {
    return e.json(200, {
      ok: false,
      mensagem: 'motor nao respondeu: ' + String(err).substring(0, 140),
    })
  }
  if (res.statusCode !== 200) {
    return e.json(200, { ok: false, mensagem: 'motor respondeu ' + res.statusCode })
  }
  let saida = {}
  try {
    saida = JSON.parse(new TextDecoder().decode(new Uint8Array(res.body)))
  } catch (_) {
    return e.json(200, { ok: false, mensagem: 'resposta do motor nao e JSON' })
  }
  return e.json(200, saida)
})

// Termos ativos e situação das fontes — para saber por que não veio notícia.
routerAdd('POST', '/backend/v1/teste/termos', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const ts = $app.findRecordsByFilter('termos', '', 'prioridade', 0, 0)
  const lista = []
  for (let i = 0; i < ts.length; i++) {
    lista.push({
      id: ts[i].id,
      nome: ts[i].getString('nome'),
      ativo: !!ts[i].getBool('ativo'),
      prioridade: ts[i].getInt('prioridade'),
    })
  }
  const fs = $app.findRecordsByFilter('fontes', '', 'nome', 0, 0)
  const fontes = []
  for (let f = 0; f < fs.length; f++) {
    fontes.push({
      nome: fs[f].getString('nome'),
      ativo: !!fs[f].getBool('ativo'),
      ultimo_status: fs[f].getString('ultimo_status'),
      ultima_leitura: fs[f].getString('ultima_leitura'),
    })
  }
  return e.json(200, { ok: true, termos: lista, fontes: fontes })
})

// Liga/desliga um termo. Sempre devolver ao estado original.
routerAdd('POST', '/backend/v1/teste/termo_ativo', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const alvo = String(corpo.nome || '').trim()
  if (alvo === '') return e.badRequestError('Informe o nome do termo.')
  try {
    const t = $app.findFirstRecordByFilter('termos', 'nome = {:n}', { n: alvo })
    t.set('ativo', !!corpo.ativo)
    $app.save(t)
    return e.json(200, { ok: true, nome: t.getString('nome'), ativo: !!t.getBool('ativo') })
  } catch (err) {
    return e.json(200, { ok: false, mensagem: String(err).substring(0, 160) })
  }
})

// Canais, com rede e estado.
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

// O vínculo rede × tipo como está no banco.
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

// Liga/desliga um par da grade. Sempre devolver ao estado original.
routerAdd('POST', '/backend/v1/teste/vinculo_ativo', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  try {
    const r = $app.findRecordById('rede_tipos', String(corpo.id || ''))
    r.set('ativo', !!corpo.ativo)
    $app.save(r)
    return e.json(200, {
      ok: true,
      id: r.id,
      rede: r.getString('tipo_rede'),
      ativo: !!r.getBool('ativo'),
    })
  } catch (err) {
    return e.json(200, { ok: false, mensagem: String(err).substring(0, 160) })
  }
})

// A conta que a grade autoriza hoje: canais ligados × criativos por canal.
routerAdd('POST', '/backend/v1/teste/simular_grade', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  function chaveSimples(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
  }

  let clienteId = ''
  try {
    clienteId = $app.findFirstRecordByFilter('clientes', "tipo = 'proprio'").id
  } catch (_) {
    return e.json(200, { ok: false, mensagem: 'sem cliente' })
  }

  const canais = $app.findRecordsByFilter(
    'canais',
    "cliente = '" + clienteId + "' && ativo = true",
    '',
    0,
    0,
  )
  const tiposAtivos = $app.findRecordsByFilter('tipos_criativo', 'ativo = true', '', 0, 0)
  const vinculos = $app.findRecordsByFilter(
    'rede_tipos',
    "ativo = true && cliente = '" + clienteId + "'",
    '',
    0,
    0,
  )
  const pares = {}
  for (let i = 0; i < vinculos.length; i++) {
    pares[
      chaveSimples(vinculos[i].getString('tipo_rede')) +
        '|' +
        String(vinculos[i].getString('tipo_criativo'))
    ] = true
  }

  // Cards = canais ligados × criativos ligados por canal (regra do Carlos).
  const resultado = []
  let total = 0
  for (let c = 0; c < canais.length; c++) {
    const rede = String(canais[c].getString('tipo_rede') || 'instagram').toLowerCase()
    const rk = chaveSimples(rede)
    const tiposDeste = []
    for (let i = 0; i < tiposAtivos.length; i++) {
      if (pares[rk + '|' + String(tiposAtivos[i].id)]) {
        tiposDeste.push(tiposAtivos[i].getString('nome'))
      }
    }
    total += tiposDeste.length
    resultado.push({
      canal: canais[c].getString('nome'),
      rede: rede,
      criativos_ligados: tiposDeste,
      qtd: tiposDeste.length,
    })
  }

  const TETO = Math.max(8, canais.length * 3)
  const noticiasQueCabem = total > 0 ? Math.floor(TETO / total) : 0

  return e.json(200, {
    ok: true,
    canais_ativos: canais.length,
    cards_por_noticia: total,
    total_cards_rodada: total * noticiasQueCabem,
    noticias_que_cabem: noticiasQueCabem,
    teto_ia: TETO,
    detalhe: resultado,
  })
})

// Lista as notícias coletadas, com o tamanho do resumo e o termo.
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

  const ns = $app.findRecordsByFilter('noticias', '', '-created', 300, 0)
  const lista = []
  for (let i = 0; i < ns.length; i++) {
    const n = ns[i]
    lista.push({
      id: n.id,
      titulo: n.getString('titulo'),
      fonte: n.getString('fonte'),
      url: n.getString('url'),
      termo: n.getString('termo'),
      virou_conteudo: !!n.getBool('virou_conteudo'),
      resumo_palavras: String(n.getString('resumo') || '')
        .split(/\s+/)
        .filter(function (p) {
          return p.length > 0
        }).length,
    })
  }
  return e.json(200, { ok: true, total: lista.length, noticias: lista })
})

// Apaga uma notícia pelo id.
//
// Existe porque o motor só gera para notícia NOVA: para provar uma rodada sem
// esperar o RSS, é preciso liberar uma que já está no banco.
routerAdd('POST', '/backend/v1/teste/apagar_noticia', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const alvo = String(corpo.id || '')
  if (alvo === '') return e.badRequestError('Informe o id.')
  try {
    const r = $app.findRecordById('noticias', alvo)
    const t = r.getString('titulo')
    $app.delete(r)
    return e.json(200, { ok: true, apagado: t })
  } catch (err) {
    return e.json(200, { ok: false, mensagem: String(err).substring(0, 160) })
  }
})
