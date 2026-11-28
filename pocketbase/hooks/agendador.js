// Agendador: chama o motor em segunda, quarta e sexta as 09:00 de Sao Paulo.
//
// Fuso: cronAdd avalia em UTC. Sao Paulo e UTC-3, entao 09:00 local = 12:00 UTC.
// Cron "0 12 * * 1,3,5" = segunda, quarta, sexta as 12:00 UTC.
//
// O motor gasta credito de IA, entao exige a chave do agendador.
// A publicacao continua manual: o agendador gera rascunho, nunca publica.
//
// Cada callback tem a sua propria copia da chamada: o JSVM do PocketBase
// executa callback em outro pool de VM e nao enxerga funcao de topo.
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

  let resultado = null
  try {
    const res = $http.send({
      url: 'https://radar-conteudo-treinari-41232.shrd01.internal.goskip.dev/backend/v1/disparar',
      method: 'POST',
      timeout: 300,
      headers: { 'Content-Type': 'application/json', 'X-Radar-Key': chave },
      body: JSON.stringify({ cliente: clienteId, chave: chave }),
    })
    if (res.statusCode === 200) {
      resultado = JSON.parse(new TextDecoder().decode(new Uint8Array(res.body)))
    } else {
      return e.json(200, { ok: false, mensagem: 'Motor respondeu ' + res.statusCode })
    }
  } catch (err) {
    return e.json(200, { ok: false, mensagem: String(err) })
  }

  return e.json(200, { ok: true, quando: new Date().toISOString(), resultado: resultado })
})

// Segunda, quarta e sexta, 12:00 UTC = 09:00 em Sao Paulo.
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

  try {
    const res = $http.send({
      url: 'https://radar-conteudo-treinari-41232.shrd01.internal.goskip.dev/backend/v1/disparar',
      method: 'POST',
      timeout: 300,
      headers: { 'Content-Type': 'application/json', 'X-Radar-Key': chave },
      body: JSON.stringify({ cliente: clienteId, chave: chave }),
    })
    $app.logger().info('radar: disparo agendado', 'status', res.statusCode, 'cliente', clienteId)
  } catch (err) {
    $app.logger().error('radar: falha no disparo agendado', 'erro', String(err))
  }
})
