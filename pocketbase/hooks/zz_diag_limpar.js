// Limpeza dos rascunhos de teste, com contagem antes de apagar.
//
// Apagar é irreversível, então a rota faz duas coisas separadas:
//   dry_run=true  -> só conta e mostra o que sairia
//   dry_run=false -> apaga
// Protegida por DIAG_ONCE e fechada no mesmo turno.
//
// NUNCA toca em variante aprovada, publicada ou descartada: o pedido foi
// "zerar os rascunhos". Também não apaga notícia — a notícia é a fonte e pode
// servir de novo; só o rascunho gerado por cima dela sai.
routerAdd('POST', '/backend/v1/diag/limpar', (e) => {
  const esperado = $secrets.get('DIAG_ONCE')
  const recebido = String(e.request.header.get('X-Diag') || '')
  if (!esperado || recebido !== esperado) return e.notFoundError('Rota não encontrada.')

  const body = e.requestInfo().body || {}
  const dry = body.dry_run !== false

  // --- o que existe hoje, por status
  const porStatus = {}
  let todas = []
  try {
    todas = $app.findRecordsByFilter('variantes', '', '-created', 0, 0)
  } catch (_) {
    todas = []
  }
  for (let i = 0; i < todas.length; i++) {
    const st = String(todas[i].getString('status') || '(vazio)')
    porStatus[st] = (porStatus[st] || 0) + 1
  }

  const rascunhos = todas.filter(function (v) {
    return String(v.getString('status')) === 'rascunho'
  })

  // Amostra para o Carlos reconhecer o que sai (sem despejar 200 linhas)
  const amostra = rascunhos.slice(0, 15).map(function (v) {
    return {
      id: v.id,
      gancho: String(v.getString('gancho') || '').substring(0, 70),
      formato: v.getString('formato'),
      criado: v.getString('created'),
    }
  })

  if (dry) {
    return e.json(200, {
      dry_run: true,
      por_status: porStatus,
      total_variantes: todas.length,
      vao_ser_apagados: rascunhos.length,
      amostra: amostra,
    })
  }

  // --- apagar, contando o que deu certo
  let apagados = 0
  const falhas = []
  for (let i = 0; i < rascunhos.length; i++) {
    try {
      $app.delete(rascunhos[i])
      apagados++
    } catch (err) {
      falhas.push({ id: rascunhos[i].id, erro: String(err).substring(0, 160) })
    }
  }

  // --- estado final
  const depois = {}
  let restantes = []
  try {
    restantes = $app.findRecordsByFilter('variantes', '', '-created', 0, 0)
  } catch (_) {
    restantes = []
  }
  for (let i = 0; i < restantes.length; i++) {
    const st = String(restantes[i].getString('status') || '(vazio)')
    depois[st] = (depois[st] || 0) + 1
  }

  return e.json(200, {
    dry_run: false,
    apagados: apagados,
    falhas: falhas,
    por_status_antes: porStatus,
    por_status_depois: depois,
    total_depois: restantes.length,
  })
})
