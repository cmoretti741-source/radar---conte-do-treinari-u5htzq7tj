// Verificação única: o que o cron de segunda gerou.
// Protegida por DIAG_ONCE, fechada no mesmo turno.
// Tudo em try/catch individual: um campo inexistente não pode derrubar a rota.
routerAdd('POST', '/backend/v1/diag/hoje', (e) => {
  const esperado = String($secrets.get('DIAG_ONCE') || '')
  const recebido = String(e.request.header.get('X-Diag') || '')
  if (esperado === '' || recebido !== esperado) return e.notFoundError('Rota não encontrada.')

  const porStatus = {}
  const deHoje = []
  const noticias = []

  let todas = []
  try {
    todas = $app.findRecordsByFilter('variantes', '', '-created', 300, 0)
  } catch (_) {
    todas = []
  }

  for (let i = 0; i < todas.length; i++) {
    const v = todas[i]
    let st = ''
    let criado = ''
    try {
      st = String(v.getString('status') || '')
    } catch (_) {
      st = ''
    }
    if (st === '') st = '(vazio)'
    porStatus[st] = (porStatus[st] || 0) + 1

    try {
      criado = String(v.getString('created') || '')
    } catch (_) {
      criado = ''
    }
    if (criado.indexOf('2026-11-30') === 0 && deHoje.length < 30) {
      const item = { id: v.id, criado: criado.substring(11, 19) }
      try {
        item.status = v.getString('status')
      } catch (_) {}
      try {
        item.formato = v.getString('formato')
      } catch (_) {}
      try {
        item.gancho = String(v.getString('gancho') || '').substring(0, 90)
      } catch (_) {}
      try {
        item.canal = v.getString('canal')
      } catch (_) {}
      deHoje.push(item)
    }
  }

  try {
    const ns = $app.findRecordsByFilter('noticias', '', '-created', 15, 0)
    for (let i = 0; i < ns.length; i++) {
      const n = {}
      try {
        n.titulo = String(ns[i].getString('titulo') || '').substring(0, 80)
      } catch (_) {}
      try {
        n.fonte = ns[i].getString('fonte')
      } catch (_) {}
      try {
        n.criado = String(ns[i].getString('created') || '').substring(0, 19)
      } catch (_) {}
      noticias.push(n)
    }
  } catch (_) {}

  return e.json(200, {
    por_status: porStatus,
    total: todas.length,
    de_hoje: deHoje,
    noticias: noticias,
  })
})
