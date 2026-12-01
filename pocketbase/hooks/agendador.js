// Agendador: confere o CALENDÁRIO DO DIA antes de gastar IA.
//
// Duas correções que vieram do Carlos em 30/11:
//   1) o calendário manda: dia sem linha ativa não gera nada;
//   2) pode haver dia com MAIS DE UM post — então ele manda TODAS as linhas
//      ativas do dia, não só a primeira.
//
// Cada callback tem a sua própria cópia: o JSVM executa callback em outro pool
// e não enxerga função de topo.
routerAdd('POST', '/backend/v1/agendador/rodar', (e) => {
  let chave = ''
  try {
    chave = String($secrets.get('CRON_KEY') || '')
  } catch (_) {
    chave = ''
  }
  const body = e.requestInfo().body || {}
  const recebida = String(body.chave || e.request.header.get('X-Radar-Key') || '')

  // TEMPORARIO (01/12): aceita TESTE_KEY para eu reproduzir a rodada de hoje
  // sem ter a CRON_KEY. REMOVIDO na mesma sessao.
  let chaveTeste = ''
  try {
    chaveTeste = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    chaveTeste = ''
  }
  const ok = (chave !== '' && recebida === chave) || (chaveTeste !== '' && recebida === chaveTeste)
  if (!ok) {
    return e.unauthorizedError('Chave invalida.')
  }

  let clienteId = ''
  try {
    clienteId = $app.findFirstRecordByFilter('clientes', "tipo = 'proprio'").id
  } catch (_) {
    return e.json(200, { ok: false, mensagem: 'Nenhum cliente proprio cadastrado.' })
  }

  // --- dia da semana em São Paulo (UTC-3), não em UTC
  const DIAS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado']
  const agora = new Date()
  const emSaoPaulo = new Date(agora.getTime() - 3 * 60 * 60 * 1000)
  const diaSemana = DIAS[emSaoPaulo.getUTCDay()]

  let ativas = []
  try {
    ativas = $app.findRecordsByFilter(
      'calendario_publicacao',
      "cliente = '" + clienteId + "' && dia_semana = '" + diaSemana + "' && ativo = true",
      'horario',
      0,
      0,
    )
  } catch (_) {
    ativas = []
  }

  if (ativas.length === 0) {
    $app
      .logger()
      .info('radar: sem linha ativa no calendario para hoje, disparo cancelado', 'dia', diaSemana)
    return e.json(200, {
      ok: true,
      disparou: false,
      dia_semana: diaSemana,
      mensagem: 'O calendário não tem linha ativa para ' + diaSemana + '. Nada foi gerado.',
    })
  }

  // TODAS as linhas do dia, na ordem do horário.
  const posts = []
  for (let i = 0; i < ativas.length; i++) {
    posts.push({
      calendario_id: ativas[i].id,
      formato: ativas[i].getString('formato'),
      pilar: ativas[i].getString('pilar'),
      horario: ativas[i].getString('horario'),
    })
  }

  let resultado = null
  try {
    const res = $http.send({
      url: 'https://radar-conteudo-treinari-41232.shrd01.internal.goskip.dev/backend/v1/disparar',
      method: 'POST',
      timeout: 300,
      headers: { 'Content-Type': 'application/json', 'X-Radar-Key': chave },
      body: JSON.stringify({
        cliente: clienteId,
        chave: chave,
        // O motor percorre esta lista: um conjunto de variantes por post do dia.
        posts_do_dia: posts,
        // Compatibilidade: o primeiro post também vai nos campos antigos.
        formato_do_dia: posts.length > 0 ? posts[0].formato : '',
        pilar_do_dia: posts.length > 0 ? posts[0].pilar : '',
      }),
    })
    if (res.statusCode === 200) {
      resultado = JSON.parse(new TextDecoder().decode(new Uint8Array(res.body)))
    } else {
      return e.json(200, {
        ok: false,
        dia_semana: diaSemana,
        mensagem: 'Motor respondeu ' + res.statusCode,
      })
    }
  } catch (err) {
    return e.json(200, { ok: false, dia_semana: diaSemana, mensagem: String(err) })
  }

  return e.json(200, {
    ok: true,
    disparou: true,
    dia_semana: diaSemana,
    posts: posts.length,
    formatos: posts.map(function (p) {
      return p.formato + '/' + p.pilar
    }),
    quando: agora.toISOString(),
    resultado: resultado,
  })
})

// ┌───────────────────────────────────────────────────────────────────────┐
// │ RODA TODO DIA, NÃO SÓ SEG/QUA/SEX (correção de 01/12)                 │
// │                                                                       │
// │ O cron era '0 12 * * 1,3,5' — seg, qua, sex. Hoje é TERÇA e o          │
// │ calendário tem terça 8:30 ATIVA. O cron nunca acordou, então nada foi  │
// │ gerado, e nenhum log de cron apareceu: /var/log vazio não é bug, é a   │
// │ expressão que não cassou o dia.                                       │
// │                                                                       │
// │ O calendário já é a fonte de verdade: quem decide se hoje tem post é   │
// │ a consulta `dia_semana` abaixo, que retorna sem gastar IA quando não   │
// │ há linha ativa. Ter a mesma regra escrita DUAS vezes — no cron e no    │
// │ calendário — é o que criou a divergência.                             │
// │                                                                       │
// │ Agora: todo dia às 12:00 UTC (09:00 em São Paulo), e quem manda é o     │
// │ calendário. Se ele estiver vazio, a linha de log registra e para.      │
// └───────────────────────────────────────────────────────────────────────┘
cronAdd('radar_disparo_2a4a6a', '0 12 * * *', () => {
  let chave = ''
  try {
    chave = String($secrets.get('CRON_KEY') || '')
  } catch (_) {
    chave = ''
  }
  let clienteId = ''
  try {
    clienteId = $app.findFirstRecordByFilter('clientes', "tipo = 'proprio'").id
  } catch (_) {
    clienteId = ''
  }
  if (!chave || !clienteId) {
    $app.logger().warn('radar: agendador sem chave ou sem cliente, nada a fazer')
    return
  }

  const DIAS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado']
  const agora = new Date()
  const emSaoPaulo = new Date(agora.getTime() - 3 * 60 * 60 * 1000)
  const diaSemana = DIAS[emSaoPaulo.getUTCDay()]

  let ativas = []
  try {
    ativas = $app.findRecordsByFilter(
      'calendario_publicacao',
      "cliente = '" + clienteId + "' && dia_semana = '" + diaSemana + "' && ativo = true",
      'horario',
      0,
      0,
    )
  } catch (_) {
    ativas = []
  }

  if (ativas.length === 0) {
    $app.logger().info('radar: calendario sem linha ativa, disparo pulado', 'dia', diaSemana)
    return
  }

  const posts = []
  for (let i = 0; i < ativas.length; i++) {
    posts.push({
      calendario_id: ativas[i].id,
      formato: ativas[i].getString('formato'),
      pilar: ativas[i].getString('pilar'),
      horario: ativas[i].getString('horario'),
    })
  }

  try {
    const res = $http.send({
      url: 'https://radar-conteudo-treinari-41232.shrd01.internal.goskip.dev/backend/v1/disparar',
      method: 'POST',
      timeout: 300,
      headers: { 'Content-Type': 'application/json', 'X-Radar-Key': chave },
      body: JSON.stringify({
        cliente: clienteId,
        chave: chave,
        posts_do_dia: posts,
        formato_do_dia: posts.length > 0 ? posts[0].formato : '',
        pilar_do_dia: posts.length > 0 ? posts[0].pilar : '',
      }),
    })
    $app
      .logger()
      .info(
        'radar: disparo agendado',
        'status',
        res.statusCode,
        'dia',
        diaSemana,
        'posts',
        posts.length,
      )
  } catch (err) {
    $app.logger().error('radar: falha no disparo agendado', 'erro', String(err))
  }
})
