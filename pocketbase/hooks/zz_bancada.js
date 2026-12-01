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
      gancho: v.getString('gancho'),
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

// Canais, com rede e se estão ativos.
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
    lista.push({
      id: cs[i].id,
      nome: cs[i].getString('nome'),
      rede: cs[i].getString('tipo_rede'),
      voz: cs[i].getString('voz'),
      ativo: !!cs[i].getBool('ativo'),
    })
  }
  return e.json(200, { ok: true, total: lista.length, canais: lista })
})

// Grade: quais tipos cada rede aceita.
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

  const ps = $app.findRecordsByFilter('rede_tipos', '', '', 0, 0)
  const lista = []
  for (let i = 0; i < ps.length; i++) {
    let tn = ''
    try {
      tn = $app.findRecordById('tipos_criativo', ps[i].getString('tipo_criativo')).getString('nome')
    } catch (_) {}
    lista.push({
      id: ps[i].id,
      rede: ps[i].getString('rede'),
      tipo: tn,
      ativo: !!ps[i].getBool('ativo'),
    })
  }
  return e.json(200, { ok: true, total: lista.length, vinculos: lista })
})

// Liga/desliga um par rede x tipo.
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
    return e.json(200, { ok: true, id: r.id, ativo: !!r.getBool('ativo') })
  } catch (err) {
    return e.json(200, { ok: false, mensagem: String(err).substring(0, 160) })
  }
})

// Quantos cards a rodada produz, sem gerar nada.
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
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
  }

  const canais = $app.findRecordsByFilter('canais', 'ativo = true', 'nome', 0, 0)
  const tiposAtivos = $app.findRecordsByFilter('tipos_criativo', 'ativo = true', 'nome', 0, 0)
  const pares = {}
  try {
    const ps = $app.findRecordsByFilter('rede_tipos', 'ativo = true', '', 0, 0)
    for (let i = 0; i < ps.length; i++) {
      pares[
        chaveSimples(ps[i].getString('rede')) + '|' + String(ps[i].getString('tipo_criativo'))
      ] = true
    }
  } catch (_) {}

  let total = 0
  const resultado = []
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
  let novas = 0
  for (let i = 0; i < ns.length; i++) {
    if (!ns[i].getBool('virou_conteudo')) novas++
  }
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
  return e.json(200, { ok: true, total: lista.length, nao_usadas: novas, noticias: lista })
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

// ---------------------------------------------------------------------------
// INVENTÁRIO E LIMPEZA DO MATERIAL DE TESTE
//
// Em Aprovar a tela lista `status = "rascunho"`; em Gerar lista
// `status = "aprovado"`. Conferido no código das duas páginas — não é
// suposição.
//
// As mídias (JPEG da peça, MP3 da narração) são campo FILE da variante
// (`arquivos_gerados`), não caminho solto. Apagar o registro leva os arquivos
// junto; por isso não existe arquivo órfão e não há passo extra de limpeza.
//
// NUNCA toca em `publicado` (histórico real) nem em `descartado` (o registro
// do que foi rejeitado). Não toca em notícia, cadastro, skill, calendário nem
// grade: zerar isso obrigaria a recadastrar tudo.
// ---------------------------------------------------------------------------

// Calendário de publicação: o que está ligado em cada dia.
// Existe porque desligar um horário era só pela tela, e a tela não me diz o
// que está lá. Foi o que aconteceu em 01/12: o Carlos pediu para desligar a
// segunda rodada de terça e eu precisei ver as linhas antes de mexer.
routerAdd('POST', '/backend/v1/teste/calendario', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const rs = $app.findRecordsByFilter('calendario_publicacao', '', 'dia_semana,horario', 0, 0)
  const lista = []
  for (let i = 0; i < rs.length; i++) {
    lista.push({
      id: rs[i].id,
      dia: rs[i].getString('dia_semana'),
      horario: rs[i].getString('horario'),
      formato: rs[i].getString('formato'),
      pilar: rs[i].getString('pilar'),
      ativo: !!rs[i].getBool('ativo'),
    })
  }
  return e.json(200, { ok: true, total: lista.length, linhas: lista })
})

// Liga/desliga UMA linha do calendário pelo id.
routerAdd('POST', '/backend/v1/teste/calendario_ativo', (e) => {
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
    const r = $app.findRecordById('calendario_publicacao', String(corpo.id || ''))
    r.set('ativo', !!corpo.ativo)
    $app.save(r)
    return e.json(200, {
      ok: true,
      id: r.id,
      dia: r.getString('dia_semana'),
      horario: r.getString('horario'),
      formato: r.getString('formato'),
      pilar: r.getString('pilar'),
      ativo: !!r.getBool('ativo'),
    })
  } catch (err) {
    return e.json(200, { ok: false, mensagem: String(err).substring(0, 200) })
  }
})

// Semeia as regras iniciais. Rota de apoio: a migration 0060 criou a coleção
// mas o try/catch escondeu por que a semente não entrou. Aqui o erro aparece.
// Idempotente: não duplica termo já existente.
routerAdd('POST', '/backend/v1/teste/regras_semear', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  let clienteId = ''
  try {
    clienteId = $app.findFirstRecordByFilter('clientes', "tipo = 'proprio'").id
  } catch (_) {
    return e.json(200, { ok: false, mensagem: 'Sem cliente proprio.' })
  }

  const semente = [
    {
      tipo: 'proibida',
      alvo: 'situacao',
      termo: 'PESSOAS',
      instrucao:
        'Nao fale de pessoas, emprego, demissao, desligamento, corte de pessoal, corte de equipe, enxugamento de quadro, reducao de time, reduzir a folha ou "cortar gastos com gente". Nao fale nem para negar.',
      o_que_fazer: 'remover',
      contexto: 'So entra quando a materia ja trata disso.',
      ordem: 1,
    },
    {
      tipo: 'proibida',
      alvo: 'situacao',
      termo: 'OFERTA',
      instrucao:
        'Nao ofereca nada: nem guia, e-book, planilha, checklist, diagnostico gratuito, mentoria ou material exclusivo. Nem "comente PALAVRA e receba", nem "chama no WhatsApp", nem "link na bio".',
      o_que_fazer: 'remover',
      contexto: 'O texto termina no conteudo.',
      ordem: 2,
    },
    {
      tipo: 'proibida',
      alvo: 'situacao',
      termo: 'ACAO DO AUTOR',
      instrucao:
        'Nao invente acao, escolha ou erro do autor: "uma vez eu fiz", "eu ja cortei", "um erro que cometi", "quando eu tentei". Primeira pessoa so para opiniao declarada.',
      o_que_fazer: 'remover',
      contexto: 'Tire a primeira pessoa e escreva o mecanismo.',
      ordem: 3,
    },
    {
      tipo: 'proibida',
      alvo: 'situacao',
      termo: 'CITACAO DE ANO',
      instrucao: 'Nao cite ano que nao esteja na materia.',
      o_que_fazer: 'remover',
      contexto: '',
      ordem: 4,
    },
    {
      tipo: 'permitida',
      alvo: 'situacao',
      termo: 'GEMBA',
      instrucao:
        'Use "Gemba" no lugar de "chao de fabrica", "planta" ou "linha de producao". Texto generalista: fabrica, logistica, comercio e agro.',
      o_que_fazer: 'avisar',
      contexto: 'Nao passar a impressao de que so trabalhamos com fabrica.',
      ordem: 5,
    },
  ]

  const criadas = []
  const erros = []
  for (let i = 0; i < semente.length; i++) {
    const r = semente[i]
    // Ja existe? Não duplica.
    let existe = []
    try {
      existe = $app.findRecordsByFilter(
        'regras_texto',
        "cliente = '" + clienteId + "' && termo = '" + String(r.termo).replace(/'/g, "\\'") + "'",
        '',
        1,
        0,
      )
    } catch (_) {
      existe = []
    }
    if (existe.length > 0) {
      erros.push(r.termo + ': ja existia')
      continue
    }
    try {
      const rec = new Record($app.findCollectionByNameOrId('regras_texto'))
      rec.set('cliente', clienteId)
      rec.set('tipo', r.tipo)
      rec.set('alvo', r.alvo)
      rec.set('termo', r.termo)
      rec.set('instrucao', r.instrucao)
      rec.set('o_que_fazer', r.o_que_fazer)
      rec.set('contexto', r.contexto)
      rec.set('ativo', true)
      rec.set('ordem', r.ordem)
      $app.save(rec)
      criadas.push(r.termo)
    } catch (err) {
      // O erro REAL, sem esconder: foi o try/catch da migration que me deixou
      // sem saber por que a semente nao entrou.
      erros.push(r.termo + ': ' + String(err).substring(0, 220))
    }
  }
  return e.json(200, { ok: erros.length === 0, criadas: criadas, erros: erros })
})

// Apaga uma regra pelo id. Existe para eu desfazer regra de TESTE sem abrir a
// tela — regra de teste esquecida censura conteúdo de verdade.
routerAdd('POST', '/backend/v1/teste/regra_apagar', (e) => {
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
  const termo = String(corpo.termo || '')
  let apagadas = 0
  try {
    let lista = []
    if (alvo !== '') {
      lista = [$app.findRecordById('regras_texto', alvo)]
    } else if (termo !== '') {
      lista = $app.findRecordsByFilter(
        'regras_texto',
        "termo = '" + termo.replace(/'/g, "\\'") + "'",
        '',
        0,
        0,
      )
    }
    for (let i = 0; i < lista.length; i++) {
      $app.delete(lista[i])
      apagadas++
    }
  } catch (err) {
    return e.json(200, { ok: false, mensagem: String(err).substring(0, 200) })
  }
  return e.json(200, { ok: true, apagadas: apagadas })
})

// Mostra o PLANO DE MÍDIA por rota (com TESTE_KEY) — a tela exige login.
//
// Existe porque a pergunta "por que não há imagem?" só tem resposta olhando a
// cascata: o papel pede mídia? existe ação? existe provedor padrão? o provedor
// está ativo e tem chave? Repetir essa leitura a olho é como eu errei antes.
routerAdd('POST', '/backend/v1/teste/plano_midia', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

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
  function comoObjeto(valor) {
    if (valor === null || valor === undefined || valor === '') return null
    try {
      const o = JSON.parse(String(valor))
      return o && typeof o === 'object' ? o : null
    } catch (_) {
      return null
    }
  }

  let variante
  try {
    variante = $app.findRecordById('variantes', String(corpo.id || ''))
  } catch (_) {
    return e.json(200, { ok: false, mensagem: 'Variante nao encontrada.' })
  }

  let tipo = null
  try {
    tipo = $app.findRecordById('tipos_criativo', variante.getString('tipo_criativo'))
  } catch (_) {
    tipo = null
  }
  if (!tipo) return e.json(200, { ok: false, mensagem: 'Variante sem tipo de criativo.' })

  const mapa = comoObjeto(tipo.get('midia_por_papel')) || {}
  const papeis = String(tipo.getString('papeis') || '')
    .split(/[,\n]/)
    .map(function (p) {
      return p.trim()
    })
    .filter(function (p) {
      return p.length > 0
    })

  const acoes = $app.findRecordsByFilter('acoes_midia', 'ativo = true', 'ordem', 0, 0)
  const acaoPorChave = {}
  for (let i = 0; i < acoes.length; i++) acaoPorChave[chave(acoes[i].getString('chave'))] = acoes[i]

  const provedores = $app.findRecordsByFilter('provedores', '', '', 0, 0)
  const provPorId = {}
  const provedoresLista = []
  for (let i = 0; i < provedores.length; i++) {
    provPorId[provedores[i].id] = provedores[i]
    provedoresLista.push({
      id: provedores[i].id,
      nome: provedores[i].getString('nome'),
      ativo: !!provedores[i].getBool('ativo'),
      chave_ref: String(provedores[i].getString('chave_ref') || ''),
    })
  }

  const matriz = $app.findRecordsByFilter('provedor_acao', '', '', 0, 0)
  const porAcao = {}
  const matrizLista = []
  for (let i = 0; i < matriz.length; i++) {
    const m = matriz[i]
    const aId = m.getString('acao')
    matrizLista.push({
      acao: aId,
      provedor: provPorId[m.getString('provedor')]
        ? provPorId[m.getString('provedor')].getString('nome')
        : m.getString('provedor'),
      suporta: !!m.getBool('suporta'),
      testado: m.getString('testado'),
    })
    // A LISTA de capazes inclui o que suporta=false? Não: só suporta=true.
    if (!m.getBool('suporta')) continue
    if (!porAcao[aId]) porAcao[aId] = []
    porAcao[aId].push(m)
  }

  // Mapa completo, para eu ver o que o tipo declara hoje.
  const mapaLista = []
  const chavesMapa = Object.keys(mapa)
  for (let i = 0; i < chavesMapa.length; i++) {
    mapaLista.push(chavesMapa[i] + ' -> ' + String(mapa[chavesMapa[i]]))
  }

  const papeisDetalhe = []
  for (let i = 0; i < papeis.length; i++) {
    const papel = papeis[i]
    const k = chave(papel)
    let acaoChave = ''
    for (let m = 0; m < chavesMapa.length; m++) {
      if (chave(chavesMapa[m]) === k) {
        acaoChave = String(mapa[chavesMapa[m]] || '')
        break
      }
    }
    if (acaoChave === '') {
      papeisDetalhe.push({ papel: papel, midia: 'nao', motivo: 'papel tipografico' })
      continue
    }
    const acao = acaoPorChave[chave(acaoChave)]
    if (!acao) {
      papeisDetalhe.push({
        papel: papel,
        midia: 'sim',
        acao: acaoChave,
        problema: 'acao inexistente',
      })
      continue
    }
    let padrao = ''
    try {
      const ps = $app.findRecordsByFilter(
        'provedor_acao_padrao',
        "cliente = '" + tipo.getString('cliente') + "' && acao = '" + acao.id + "' && ativo = true",
        '',
        1,
        0,
      )
      if (ps.length > 0) padrao = ps[0].getString('provedor')
    } catch (_) {}
    const capazes = (porAcao[acao.id] || []).map(function (m) {
      const p = provPorId[m.getString('provedor')]
      return {
        nome: p ? p.getString('nome') : '?',
        ativo: p ? !!p.getBool('ativo') : false,
        testado: m.getString('testado'),
        chave_ref: p ? String(p.getString('chave_ref') || '') : '',
      }
    })
    papeisDetalhe.push({
      papel: papel,
      midia: 'sim',
      acao: acao.getString('nome'),
      acao_chave: acao.getString('chave'),
      provedor_padrao:
        padrao === '' ? 'NENHUM' : provPorId[padrao] ? provPorId[padrao].getString('nome') : padrao,
      capazes: capazes,
    })
  }

  return e.json(200, {
    ok: true,
    tipo: tipo.getString('nome'),
    cliente: tipo.getString('cliente'),
    papeis: tipo.getString('papeis'),
    papeis_com_imagem: tipo.getString('papeis_com_imagem'),
    midia_por_papel: mapaLista,
    detalhe: papeisDetalhe,
    // Diagnóstico cru: quando "capazes: []" aparece, é aqui que se vê se o
    // problema é a matriz vazia, o provedor inativo ou o suporta=false.
    provedores: provedoresLista,
    matriz_acao: matrizLista,
  })
})

// Mostra o briefing de uma variante: as peças, o texto e o campo `imagem` de
// cada uma. É a conferência que faltava — a tela mostra as lâminas montadas e
// diz "7 peça(s)", mas não diz se o briefing PEDIU imagem. Sem isto eu fico
// olhando o card e chutando.
routerAdd('POST', '/backend/v1/teste/briefing', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  let v
  try {
    v = $app.findRecordById('variantes', String(corpo.id || ''))
  } catch (_) {
    return e.json(200, { ok: false, mensagem: 'Variante nao encontrada.' })
  }

  // JSONField volta como ARRAY DE BYTES no JSVM (chaves 0,1,2...). String()
  // devolve o JSON em texto; JSON.parse transforma em objeto.
  let br = null
  const cru = v.get('briefing')
  if (cru !== null && cru !== undefined && cru !== '') {
    try {
      br = JSON.parse(String(cru))
    } catch (_) {
      br = null
    }
  }

  // O tipo e a sua regra de imagens.
  let tipo = null
  const tipoId = v.getString('tipo_criativo')
  if (tipoId !== '') {
    try {
      tipo = $app.findRecordById('tipos_criativo', tipoId)
    } catch (_) {
      tipo = null
    }
  }

  const laminas = br && br.laminas ? br.laminas : []
  const pecas = []
  let comImagem = 0
  for (let i = 0; i < laminas.length; i++) {
    const l = laminas[i] || {}
    const img = String(l.imagem || '')
    const temCena = img !== '' && img.indexOf('tipografico') !== 0
    if (temCena) comImagem++
    pecas.push({
      n: l.n,
      papel: l.papel,
      tem_imagem: temCena,
      imagem: img.substring(0, 120),
      texto: String(l.texto || '').substring(0, 60),
    })
  }

  // A marca que decide: se `visual_cena` for vazio ou "tipografico", o
  // briefing nasce sem imagem por mais que o tipo peça.
  let marcaInfo = null
  try {
    const canal = $app.findRecordById('canais', v.getString('canal'))
    const voz = canal.getString('voz')
    const ms = $app.findRecordsByFilter('marcas', "voz = '" + voz + "'", '', 1, 0)
    if (ms.length > 0) {
      marcaInfo = {
        voz: voz,
        visual_cena: ms[0].getString('visual_cena'),
        visual_estilo: ms[0].getString('visual_estilo'),
        visual_proporcao: ms[0].getString('visual_proporcao'),
        visual_cores: ms[0].getString('visual_cores'),
      }
    }
  } catch (_) {}

  return e.json(200, {
    ok: true,
    id: v.id,
    tipo: tipo ? tipo.getString('nome') : '',
    papeis: tipo ? tipo.getString('papeis') : '',
    papeis_com_imagem: tipo ? tipo.getString('papeis_com_imagem') : '',
    saida: br ? String(br.saida || '') : '',
    laminas: laminas.length,
    com_imagem: comImagem,
    marca: marcaInfo,
    pecas: pecas,
  })
})

// Cria uma regra de texto. É o que a TELA faz, mas por rota: serve para eu
// provar que uma regra nova passa a valer sem publicar código.
routerAdd('POST', '/backend/v1/teste/regra_criar', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  if (String(corpo.termo || '').trim() === '') return e.badRequestError('Informe o termo.')

  let clienteId = ''
  try {
    clienteId = $app.findFirstRecordByFilter('clientes', "tipo = 'proprio'").id
  } catch (_) {
    return e.json(200, { ok: false, mensagem: 'Sem cliente proprio.' })
  }

  try {
    const rec = new Record($app.findCollectionByNameOrId('regras_texto'))
    rec.set('cliente', clienteId)
    rec.set('tipo', String(corpo.tipo || 'proibida'))
    rec.set('alvo', String(corpo.alvo || 'palavra'))
    rec.set('termo', String(corpo.termo))
    if (corpo.instrucao) rec.set('instrucao', String(corpo.instrucao))
    if (corpo.o_que_fazer) rec.set('o_que_fazer', String(corpo.o_que_fazer))
    if (corpo.substituir_por !== undefined) rec.set('substituir_por', String(corpo.substituir_por))
    if (corpo.tipos) rec.set('tipos', String(corpo.tipos))
    if (corpo.contexto) rec.set('contexto', String(corpo.contexto))
    rec.set('ativo', corpo.ativo === undefined ? true : !!corpo.ativo)
    rec.set('ordem', corpo.ordem === undefined ? 10 : Number(corpo.ordem))
    $app.save(rec)
    return e.json(200, { ok: true, id: rec.id, termo: String(corpo.termo) })
  } catch (err) {
    return e.json(200, { ok: false, mensagem: String(err).substring(0, 300) })
  }
})

// Lista as regras de texto cadastradas na tela (Configuração > Regras de texto).
// Serve para eu conferir o que a IA está recebendo sem abrir a tela.
routerAdd('POST', '/backend/v1/teste/regras_texto', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  let lista = []
  try {
    lista = $app.findRecordsByFilter('regras_texto', '', 'ordem', 0, 0)
  } catch (err) {
    return e.json(200, { ok: false, mensagem: String(err).substring(0, 200) })
  }

  const saida = []
  for (let i = 0; i < lista.length; i++) {
    const r = lista[i]
    saida.push({
      id: r.id,
      tipo: r.getString('tipo'),
      alvo: r.getString('alvo'),
      termo: r.getString('termo'),
      o_que_fazer: r.getString('o_que_fazer'),
      substituir_por: r.getString('substituir_por'),
      instrucao: String(r.getString('instrucao') || '').substring(0, 80),
      tipos: r.getString('tipos'),
      ativo: !!r.getBool('ativo'),
      ordem: r.getInt('ordem'),
    })
  }
  return e.json(200, { ok: true, total: saida.length, regras: saida })
})

// Diz o que existe. Não apaga nada.
routerAdd('POST', '/backend/v1/teste/inventario', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const conta = function (colecao) {
    try {
      return $app.findRecordsByFilter(colecao, '', '', 0, 0).length
    } catch (_) {
      return -1
    }
  }

  const porStatus = {}
  let total = 0
  let arquivos = 0
  let comGeracao = 0
  let comDrive = 0
  try {
    const vs = $app.findRecordsByFilter('variantes', '', '', 0, 0)
    total = vs.length
    for (let i = 0; i < vs.length; i++) {
      const st = String(vs[i].getString('status') || '(vazio)')
      porStatus[st] = (porStatus[st] || 0) + 1
      const ag = vs[i].get('arquivos_gerados')
      if (ag) {
        try {
          const arr = JSON.parse(String(ag))
          if (arr && arr.length) arquivos += arr.length
        } catch (_) {}
      }
      if (String(vs[i].getString('geracao') || '') !== '') comGeracao++
      if (String(vs[i].getString('drive_pasta') || '') !== '') comDrive++
    }
  } catch (_) {}

  return e.json(200, {
    ok: true,
    variantes: {
      total: total,
      por_status: porStatus,
      arquivos_gerados: arquivos,
      com_geracao: comGeracao,
      com_drive: comDrive,
    },
    noticias: conta('noticias'),
    disparos: conta('disparos'),
    geracoes: conta('geracoes'),
    publicacoes: conta('publicacoes'),
  })
})

// Apaga o material de teste: rascunho (Aprovar) e/ou aprovado (Gerar).
//
// `simular` padrão é TRUE. Só apaga com `simular: false`.
// Devolve um id e o nome de um arquivo de amostra, para eu conferir do lado de
// fora se o binário sumiu junto com o registro.
routerAdd('POST', '/backend/v1/teste/limpar_material', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const escopo = String(corpo.escopo || 'ambos')
  const simular = corpo.simular === undefined ? true : !!corpo.simular

  const alvos = []
  if (escopo === 'aprovacao' || escopo === 'ambos') alvos.push('rascunho')
  if (escopo === 'gerar' || escopo === 'ambos') alvos.push('aprovado')
  if (alvos.length === 0) return e.badRequestError('Escopo invalido.')

  const filtro = alvos
    .map(function (s) {
      return 'status = "' + s + '"'
    })
    .join(' || ')

  let lista = []
  try {
    lista = $app.findRecordsByFilter('variantes', filtro, '', 0, 0)
  } catch (err) {
    return e.json(200, { ok: false, mensagem: String(err).substring(0, 200) })
  }

  const porStatus = {}
  let arquivos = 0
  let amostraId = ''
  let amostraArquivo = ''
  for (let i = 0; i < lista.length; i++) {
    const st = String(lista[i].getString('status'))
    porStatus[st] = (porStatus[st] || 0) + 1
    const ag = lista[i].get('arquivos_gerados')
    if (ag) {
      try {
        const arr = JSON.parse(String(ag))
        if (arr && arr.length) {
          arquivos += arr.length
          if (amostraId === '') {
            amostraId = lista[i].id
            amostraArquivo = String(arr[0])
          }
        }
      } catch (_) {}
    }
  }

  if (simular) {
    return e.json(200, {
      ok: true,
      simulado: true,
      escopo: escopo,
      apagaria: lista.length,
      por_status: porStatus,
      arquivos: arquivos,
      amostra: amostraId ? { variante: amostraId, arquivo: amostraArquivo } : null,
      mensagem: 'Nada foi apagado. Envie simular: false para apagar.',
    })
  }

  let apagados = 0
  const falhas = []
  for (let i = 0; i < lista.length; i++) {
    try {
      $app.delete(lista[i])
      apagados++
    } catch (err) {
      if (falhas.length < 10) {
        falhas.push({ id: lista[i].id, erro: String(err).substring(0, 120) })
      }
    }
  }

  // Lotes de geração dos testes ficavam apontando para variantes que não
  // existem mais. Apago os que não têm nenhum item vivo.
  let lotesApagados = 0
  try {
    const lotes = $app.findRecordsByFilter('geracoes', '', '', 0, 0)
    for (let i = 0; i < lotes.length; i++) {
      let itens = []
      try {
        itens = JSON.parse(String(lotes[i].get('itens'))) || []
      } catch (_) {
        itens = []
      }
      let vivos = 0
      for (let j = 0; j < itens.length; j++) {
        try {
          $app.findRecordById('variantes', String(itens[j].variante))
          vivos++
        } catch (_) {}
      }
      if (vivos === 0) {
        try {
          $app.delete(lotes[i])
          lotesApagados++
        } catch (_) {}
      }
    }
  } catch (_) {}

  return e.json(200, {
    ok: true,
    simulado: false,
    escopo: escopo,
    apagados: apagados,
    por_status: porStatus,
    arquivos: arquivos,
    amostra: amostraId ? { variante: amostraId, arquivo: amostraArquivo } : null,
    lotes_apagados: lotesApagados,
    falhas: falhas,
  })
})
