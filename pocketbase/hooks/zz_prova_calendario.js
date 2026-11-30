// Verificação única: prova que o calendário manda no disparo.
// Roda o motor HOJE passando formato/pilar como o agendador passaria, e
// mostra o que saiu. Não publica nada.
// Protegida por DIAG_ONCE, fechada no mesmo turno.
routerAdd('POST', '/backend/v1/diag/prova_calendario', (e) => {
  const esperado = String($secrets.get('DIAG_ONCE') || '')
  const recebido = String(e.request.header.get('X-Diag') || '')
  if (esperado === '' || recebido !== esperado) return e.notFoundError('Rota não encontrada.')

  const chave = String($secrets.get('CRON_KEY') || '')
  let clienteId = ''
  try {
    clienteId = $app.findFirstRecordByFilter('clientes', "tipo = 'proprio'").id
  } catch (_) {
    clienteId = ''
  }

  // 1) Qual dia é hoje em São Paulo?
  const DIAS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado']
  const agora = new Date()
  const emSP = new Date(agora.getTime() - 3 * 60 * 60 * 1000)
  const diaSemana = DIAS[emSP.getUTCDay()]

  // 2) O que o calendário tem ligado?
  const calendario = []
  try {
    const todas = $app.findRecordsByFilter(
      'calendario_publicacao',
      "cliente = '" + clienteId + "'",
      'dia_semana',
      0,
      0,
    )
    for (let i = 0; i < todas.length; i++) {
      calendario.push({
        dia: todas[i].getString('dia_semana'),
        formato: todas[i].getString('formato'),
        pilar: todas[i].getString('pilar'),
        horario: todas[i].getString('horario'),
        ativo: todas[i].getBool('ativo'),
      })
    }
  } catch (_) {}

  // 3) Linha ativa de hoje?
  let ativasHoje = []
  try {
    ativasHoje = $app.findRecordsByFilter(
      'calendario_publicacao',
      "cliente = '" + clienteId + "' && dia_semana = '" + diaSemana + "' && ativo = true",
      'horario',
      0,
      0,
    )
  } catch (_) {}

  const resposta = {
    dia_semana: diaSemana,
    calendario: calendario,
    ativas_hoje: ativasHoje.length,
  }

  if (ativasHoje.length === 0) {
    resposta.resultado = 'SEM linha ativa hoje — o agendador NAO dispararia.'
    return e.json(200, resposta)
  }

  const formato = ativasHoje[0].getString('formato')
  const pilar = ativasHoje[0].getString('pilar')
  resposta.formato_do_dia = formato
  resposta.pilar_do_dia = pilar

  // 4) Roda o motor exatamente como o agendador rodaria.
  let resp
  try {
    resp = $http.send({
      url: 'https://radar-conteudo-treinari-41232.shrd01.internal.goskip.dev/backend/v1/disparar',
      method: 'POST',
      timeout: 300,
      headers: { 'Content-Type': 'application/json', 'X-Radar-Key': chave },
      body: JSON.stringify({
        cliente: clienteId,
        chave: chave,
        formato_do_dia: formato,
        pilar_do_dia: pilar,
        origem: 'prova_calendario',
      }),
    })
  } catch (err) {
    resposta.erro_rede = String(err)
    return e.json(200, resposta)
  }

  resposta.status_motor = resp.statusCode
  try {
    resposta.motor = JSON.parse(
      String(new TextDecoder().decode(new Uint8Array(resp.body))).substring(0, 2000),
    )
  } catch (_) {
    resposta.corpo = String(new TextDecoder().decode(new Uint8Array(resp.body))).substring(0, 500)
  }

  return e.json(200, resposta)
})
