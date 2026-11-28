// Agendador: roda o motor em segunda, quarta e sexta.
//
// Fuso: cronAdd avalia em UTC. Sao Paulo e UTC-3. Para rodar as 09:00 no
// horario de Brasilia, o cron e "0 12 * * 1,3,5" (12:00 UTC).
// Em 2a/4a/6a o motor gera o rascunho; a PUBLICACAO continua manual, porque
// publicar sem aprovacao nao e o combinado.
//
// Protegido por CRON_KEY: sem a chave, a rota nao roda nada. Isso impede que a
// automacao seja disparada por qualquer chamada externa.
routerAdd('POST', '/backend/v1/agendador/rodar', (e) => {
  // Chave confere?
  let esperado = ''
  try {
    esperado = String($secrets.get('CRON_KEY') || '')
  } catch (_) {
    esperado = ''
  }
  const body = e.requestInfo().body || {}
  const recebido = String(body.chave || e.request.header.get('X-Radar-Key') || '')

  if (!esperado || recebido !== esperado) {
    return e.unauthorizedError('Chave invalida.')
  }

  // Qual cliente? Hoje um so; pega o proprio.
  let clienteId = ''
  try {
    const cl = $app.findFirstRecordByFilter('clientes', "tipo = 'proprio'")
    clienteId = cl.id
  } catch (_) {
    return e.json(200, { ok: false, mensagem: 'Nenhum cliente proprio cadastrado.' })
  }

  // Chama o proprio motor pelo HTTP interno, para nao duplicar a logica.
  // O host do backend e o mesmo que serve esta rota.
  const base = 'http://127.0.0.1:8090'
  let resultado = null
  try {
    const res = $http.send({
      url: base + '/backend/v1/disparar',
      method: 'POST',
      timeout: 300,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cliente: clienteId }),
    })
    if (res.statusCode === 200) {
      resultado = JSON.parse(new TextDecoder().decode(new Uint8Array(res.body)))
    } else {
      return e.json(200, {
        ok: false,
        mensagem: 'Motor respondeu ' + res.statusCode,
      })
    }
  } catch (err) {
    return e.json(200, { ok: false, mensagem: 'Nao consegui chamar o motor: ' + String(err) })
  }

  return e.json(200, { ok: true, quando: new Date().toISOString(), resultado: resultado })
})

// Segunda, quarta e sexta as 12:00 UTC = 09:00 em Sao Paulo.
cronAdd('radar_disparo_2a4a6a', '0 12 * * 1,3,5', () => {
  let clienteId = ''
  try {
    const cl = $app.findFirstRecordByFilter('clientes', "tipo = 'proprio'")
    clienteId = cl.id
  } catch (_) {
    return
  }

  try {
    const res = $http.send({
      url: 'http://127.0.0.1:8090/backend/v1/disparar',
      method: 'POST',
      timeout: 300,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cliente: clienteId }),
    })
    $app.logger().info('radar: disparo agendado', 'status', res.statusCode, 'cliente', clienteId)
  } catch (err) {
    $app.logger().error('radar: falha no disparo agendado', 'erro', String(err))
  }
})
