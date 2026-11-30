// Verificação única: o que o cron de segunda gerou.
// Protegida por DIAG_ONCE, fechada no mesmo turno.
routerAdd('POST', '/backend/v1/diag/hoje', (e) => {
  const esperado = $secrets.get('DIAG_ONCE')
  const recebido = String(e.request.header.get('X-Diag') || '')
  if (!esperado || recebido !== esperado) return e.notFoundError('Rota não encontrada.')

  const saida = { por_status: {}, variantes_hoje: [], noticias_hoje: [], ultimo_disparo: null }

  let todas = []
  try {
    todas = $app.findRecordsByFilter('variantes', '', '-created', 0, 0)
  } catch (_) {
    todas = []
  }
  for (let i = 0; i < todas.length; i++) {
    const st = String(todas[i].getString('status') || '(vazio)')
    saida.por_status[st] = (saida.por_status[st] || 0) + 1
  }

  // Só o que nasceu hoje (UTC 30/11)
  const hoje = '2026-11-30'
  for (let i = 0; i < todas.length; i++) {
    const v = todas[i]
    const criado = String(v.getString('created') || '')
    if (criado.indexOf(hoje) !== 0) continue
    if (saida.variantes_hoje.length >= 30) break
    saida.variantes_hoje.push({
      id: v.id,
      status: v.getString('status'),
      formato: v.getString('formato'),
      voz: v.getString('voz'),
      canal: v.getString('canal'),
      gancho: String(v.getString('gancho') || '').substring(0, 90),
      criado: criado.substring(11, 19),
      tem_briefing: String(v.get('briefing') || '').length > 20,
    })
  }

  try {
    const ns = $app.findRecordsByFilter('noticias', '', '-created', 15, 0)
    saida.noticias_hoje = ns.map(function (n) {
      return {
        titulo: String(n.getString('titulo') || '').substring(0, 80),
        fonte: n.getString('fonte'),
        criado: String(n.getString('created') || '').substring(0, 19),
      }
    })
  } catch (_) {}

  try {
    const ds = $app.findRecordsByFilter('disparos', '', '-created', 3, 0)
    saida.ultimo_disparo = ds.map(function (d) {
      return {
        criado: String(d.getString('created') || '').substring(0, 19),
        noticias: d.getInt('noticias'),
        variantes: d.getInt('variantes'),
        origem: d.getString('origem'),
      }
    })
  } catch (_) {}

  return e.json(200, saida)
})
