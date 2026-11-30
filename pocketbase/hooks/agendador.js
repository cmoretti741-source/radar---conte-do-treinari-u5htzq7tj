// Agendador: confere o CALENDÁRIO DO DIA antes de gastar IA.
//
// Antes ele disparava toda segunda, quarta e sexta, sem olhar o calendário.
// Em 30/11 o Carlos mostrou o print: só a linha de SEGUNDA (Carrossel · Prova)
// está ativa — e o motor gerou 12 variantes em quatro canais no dia anterior.
//
// Agora, antes de qualquer chamada de IA:
//   1) calcula o dia da semana em São Paulo (o cron roda em UTC);
//   2) procura linha ATIVA no calendário para esse dia;
//   3) sem linha ativa -> não dispara, e registra o motivo no log.
//
// Assim o calendário passa a ser o liga/desliga de verdade.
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

  if (!chave || recebida !== chave) {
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

  const formatoDoDia = ativas[0].getString('formato')
  const pilarDoDia = ativas[0].getString('pilar')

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
        // O motor usa estes dois campos para decidir o que gerar.
        formato_do_dia: formatoDoDia,
        pilar_do_dia: pilarDoDia,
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
    formato: formatoDoDia,
    pilar: pilarDoDia,
    quando: agora.toISOString(),
    resultado: resultado,
  })
})

// Segunda, quarta e sexta, 12:00 UTC = 09:00 em São Paulo.
// O dia da semana é reconferido DENTRO do callback contra o calendário: o cron
// só acorda nesses dias, mas quem decide se gera é a configuração do Carlos.
cronAdd('radar_disparo_2a4a6a', '0 12 * * 1,3,5', () => {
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

  let formato = ''
  let pilar = ''
  try {
    formato = ativas[0].getString('formato')
    pilar = ativas[0].getString('pilar')
  } catch (_) {}

  try {
    const res = $http.send({
      url: 'https://radar-conteudo-treinari-41232.shrd01.internal.goskip.dev/backend/v1/disparar',
      method: 'POST',
      timeout: 300,
      headers: { 'Content-Type': 'application/json', 'X-Radar-Key': chave },
      body: JSON.stringify({
        cliente: clienteId,
        chave: chave,
        formato_do_dia: formato,
        pilar_do_dia: pilar,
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
        'formato',
        formato,
        'pilar',
        pilar,
      )
  } catch (err) {
    $app.logger().error('radar: falha no disparo agendado', 'erro', String(err))
  }
})
