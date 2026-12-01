// BANCADA DE TESTE — parte B. Ver zz_bancada_a.js para o cabeçalho completo.
//
// DIVIDIDA EM 4 ARQUIVOS (02/12): o arquivo único passou de 75 mil caracteres,
// e a ferramenta de escrita truncava o conteúdo — o que corromperia a bancada
// em silêncio. Cada parte é um arquivo de hook válido por si, com as 21 rotas
// somadas. Os nomes ficam em ordem alfabética para a leitura ser previsível.
//
// Regra que vale nas quatro partes: nada aqui publica, e rota de teste não
// tem cópia de lógica do motor.

// Diagnostico da coleta: quais termos estao ativos e por que os itens do RSS
// nao casaram. Foi criada porque o disparo devolveu "0 casaram" em 316 itens e
// nao havia como saber se era termo estreito, termo vazio ou fonte errada.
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
      sinonimos: String(ts[i].get('sinonimos') || ''),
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

// Liga/desliga um termo. Só para teste, sempre devolver depois.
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
  if (alvo === '') {
    const ts = $app.findRecordsByFilter('termos', '', 'prioridade', 0, 0)
    return e.json(200, {
      ok: true,
      termos: ts.map(function (t) {
        return { id: t.id, nome: t.getString('nome'), ativo: !!t.getBool('ativo') }
      }),
    })
  }
  try {
    const t = $app.findFirstRecordByFilter('termos', 'nome = {:n}', { n: alvo })
    t.set('ativo', !!corpo.ativo)
    $app.save(t)
    return e.json(200, { ok: true, nome: t.getString('nome'), ativo: !!t.getBool('ativo') })
  } catch (err) {
    return e.json(200, { ok: false, mensagem: String(err).substring(0, 160) })
  }
})

// Liga/desliga um par (rede, tipo) na grade. Só para teste.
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

  const alvo = String(corpo.id || '').trim()
  if (alvo === '') return e.badRequestError('Informe o id do vinculo.')
  try {
    const r = $app.findRecordById('rede_tipos', alvo)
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

// REPRODUZ o filtro que o motor faz antes de gerar: para cada canal ativo,
// diz qual tipo ele receberia e se a grade autoriza.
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

  function semAc(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
  }
  function chaveSimples(s) {
    return semAc(String(s || ''))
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

  // REGRA DO CARLOS: cards = canais ligados x criativos ligados por canal.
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
  const porNoticia = total > 0 ? total : 1
  const noticiasQueCabem = total > 0 ? Math.floor(TETO / porNoticia) : 0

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

// Liga/desliga um canal. Sempre desligar de volta no fim do teste.
routerAdd('POST', '/backend/v1/teste/canal_ativo', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const alvo = String(corpo.id || '').trim()
  if (alvo === '') return e.badRequestError('Informe o id do canal.')
  try {
    const c = $app.findRecordById('canais', alvo)
    c.set('ativo', !!corpo.ativo)
    $app.save(c)
    return e.json(200, {
      ok: true,
      id: c.id,
      nome: c.getString('nome'),
      ativo: !!c.getBool('ativo'),
    })
  } catch (err) {
    return e.json(200, { ok: false, mensagem: String(err).substring(0, 160) })
  }
})
