// Rota de verificação única: roda o disparo AGORA, com a chave do agendador,
// para provar que o motor funciona antes do primeiro cron de segunda-feira.
// Protegida por DIAG_ONCE e fechada no mesmo turno.
//
// Não inventa nada: chama exatamente o que o cronAdd chamaria.
routerAdd('POST', '/backend/v1/diag/disparo', (e) => {
  const esperado = $secrets.get('DIAG_ONCE')
  const recebido = String(e.request.header.get('X-Diag') || '')
  if (!esperado || recebido !== esperado) return e.notFoundError('Rota não encontrada.')

  const chave = String($secrets.get('CRON_KEY') || '')
  let clienteId = ''
  try {
    clienteId = $app.findFirstRecordByFilter('clientes', "tipo = 'proprio'").id
  } catch (_) {
    clienteId = ''
  }

  const diagnostico = {
    tem_chave_cron: chave !== '',
    cliente_id: clienteId,
    fontes_ativas: 0,
    termos_ativos: 0,
    canais_ativos: 0,
    noticias_antes: 0,
  }

  try {
    diagnostico.fontes_ativas = $app.findRecordsByFilter(
      'fontes',
      "ativo = true && cliente = '" + clienteId + "'",
      '',
      0,
      0,
    ).length
  } catch (_) {}
  try {
    diagnostico.termos_ativos = $app.findRecordsByFilter(
      'termos',
      "ativo = true && cliente = '" + clienteId + "'",
      '',
      0,
      0,
    ).length
  } catch (_) {}
  try {
    diagnostico.canais_ativos = $app.findRecordsByFilter(
      'canais',
      "ativo = true && cliente = '" + clienteId + "'",
      '',
      0,
      0,
    ).length
  } catch (_) {}
  try {
    diagnostico.noticias_antes = $app.findRecordsByFilter('noticias', '', '', 0, 0).length
  } catch (_) {}

  if (!chave || !clienteId) {
    return e.json(200, { ok: false, motivo: 'sem chave ou sem cliente', diagnostico: diagnostico })
  }

  // Mesma chamada que o cronAdd faz, sem atalho: provar o caminho real.
  let resp
  try {
    resp = $http.send({
      url: 'https://radar-conteudo-treinari-41232.shrd01.internal.goskip.dev/backend/v1/disparar',
      method: 'POST',
      timeout: 300,
      headers: { 'Content-Type': 'application/json', 'X-Radar-Key': chave },
      body: JSON.stringify({ cliente: clienteId, chave: chave }),
    })
  } catch (err) {
    return e.json(200, { ok: false, erro_rede: String(err), diagnostico: diagnostico })
  }

  let corpo = ''
  try {
    corpo = String(new TextDecoder().decode(new Uint8Array(resp.body)))
  } catch (_) {
    corpo = ''
  }

  let noticiasDepois = 0
  try {
    noticiasDepois = $app.findRecordsByFilter('noticias', '', '', 0, 0).length
  } catch (_) {}

  return e.json(200, {
    ok: resp.statusCode === 200,
    status_motor: resp.statusCode,
    corpo: corpo.substring(0, 1500),
    noticias_depois: noticiasDepois,
    noticias_novas: noticiasDepois - diagnostico.noticias_antes,
    diagnostico: diagnostico,
  })
})
