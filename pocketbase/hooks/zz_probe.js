// SONDA DA IA — temporária, para descobrir por que o $ai.chat não devolve texto.
routerAdd('POST', '/backend/v1/teste/ai_probe', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  if (esperada === '' || String(corpo.chave || '') !== esperada) {
    return e.unauthorizedError('Chave invalida.')
  }

  const out = {}
  const pedido = 'Responda exatamente: {"gancho":"teste","texto":"teste"}'

  try {
    const r1 = $ai.chat({ model: 'fast', messages: [{ role: 'user', content: pedido }] })
    out.fast = {
      tipo: typeof r1,
      chaves: Object.keys(r1 || {}),
      content: String((r1 && r1.content) || '').substring(0, 300),
    }
  } catch (err) {
    out.erro_fast = String(err).substring(0, 300)
  }

  try {
    const r2 = $ai.chat({ model: 'reasoning', messages: [{ role: 'user', content: pedido }] })
    out.reasoning = {
      tipo: typeof r2,
      chaves: Object.keys(r2 || {}),
      content: String((r2 && r2.content) || '').substring(0, 300),
    }
  } catch (err2) {
    out.erro_reasoning = String(err2).substring(0, 300)
  }

  return e.json(200, out)
})
