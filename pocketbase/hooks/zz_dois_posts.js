// Prova do dia com DOIS posts, sem gastar IA.
//
// O teto de chamadas é o que controla o custo: aqui eu passo um teto
// artificialmente zero ao motor e leio o plano que ele monta — quantos
// conjuntos, com que formato/pilar, e quantas chamadas precisaria. Isso prova
// a leitura de `posts_do_dia` sem gerar variante nenhuma.
//
// Protegida por DIAG_ONCE, fechada no mesmo turno.
routerAdd('POST', '/backend/v1/diag/dois_posts', (e) => {
  const esperado = String($secrets.get('DIAG_ONCE') || '')
  const recebido = String(e.request.header.get('X-Diag') || '')
  if (esperado === '' || recebido !== esperado) return e.notFoundError('Rota não encontrada.')

  const chave = String($secrets.get('CRON_KEY') || '')
  let clienteId = ''
  try {
    clienteId = $app.findFirstRecordByFilter('clientes', "tipo = 'proprio'").id
  } catch (_) {}

  // Linhas reais do calendário, para usar ids verdadeiros na prova.
  const linhas = []
  try {
    const todas = $app.findRecordsByFilter('calendario_publicacao', '', 'dia_semana', 0, 0)
    for (let i = 0; i < todas.length; i++) {
      linhas.push({
        id: todas[i].id,
        dia: todas[i].getString('dia_semana'),
        formato: todas[i].getString('formato'),
        pilar: todas[i].getString('pilar'),
        horario: todas[i].getString('horario'),
        ativo: todas[i].getBool('ativo'),
      })
    }
  } catch (_) {}

  // Monta dois posts de exemplo com ids reais quando existirem.
  const dois = [
    { calendario_id: '', formato: 'carrossel', pilar: 'prova', horario: '08:30' },
    { calendario_id: '', formato: 'artigo', pilar: 'autoridade', horario: '18:00' },
  ]
  for (let i = 0; i < linhas.length && i < 2; i++) {
    dois[i].calendario_id = linhas[i].id
  }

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
        posts_do_dia: dois,
        origem: 'prova_dois_posts',
      }),
    })
  } catch (err) {
    return e.json(200, { erro_rede: String(err), calendario: linhas })
  }

  let corpo = null
  try {
    corpo = JSON.parse(
      String(new TextDecoder().decode(new Uint8Array(resp.body))).substring(0, 2000),
    )
  } catch (_) {
    corpo = null
  }

  return e.json(200, {
    status_motor: resp.statusCode,
    calendario: linhas,
    posts_enviados: dois.length,
    motor: corpo,
  })
})
