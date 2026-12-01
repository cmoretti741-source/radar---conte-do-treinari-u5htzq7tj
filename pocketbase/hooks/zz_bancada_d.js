// BANCADA DE TESTE — parte D. Ver zz_bancada_a.js para o cabeçalho completo.

// Mostra a fila: cards em rascunho com tipo, status e tamanho.
routerAdd('POST', '/backend/v1/teste/fila', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const vs = $app.findRecordsByFilter('variantes', '', '-created', 300, 0)
  const lista = []
  for (let i = 0; i < vs.length; i++) {
    const v = vs[i]
    let canalNome = ''
    let tipoNome = ''
    try {
      canalNome = $app.findRecordById('canais', v.getString('canal')).getString('nome')
    } catch (_) {}
    try {
      tipoNome = $app
        .findRecordById('tipos_criativo', v.getString('tipo_criativo'))
        .getString('nome')
    } catch (_) {}
    lista.push({
      id: v.id,
      tipo: tipoNome || v.getString('formato'),
      formato: v.getString('formato'),
      status: v.getString('status'),
      canal: canalNome,
      palavras: String(v.getString('texto') || '')
        .split(/\s+/)
        .filter(function (p) {
          return p.length > 0
        }).length,
    })
  }
  return e.json(200, { ok: true, total: lista.length, fila: lista })
})

// Le a skill de um tipo, para eu conferir o texto que esta no banco.
routerAdd('POST', '/backend/v1/teste/skill', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const nome = String(corpo.tipo || '').trim()
  if (nome === '') return e.badRequestError('Informe o tipo.')
  const ts = $app.findRecordsByFilter('tipos_criativo', '', 'nome', 0, 0)
  for (let i = 0; i < ts.length; i++) {
    if (ts[i].getString('nome').toLowerCase() === nome.toLowerCase()) {
      return e.json(200, {
        ok: true,
        tipo: ts[i].getString('nome'),
        chars: String(ts[i].getString('skill') || '').length,
        skill: ts[i].getString('skill'),
      })
    }
  }
  return e.json(200, { ok: false, mensagem: 'Tipo nao encontrado: ' + nome })
})

// Le o texto completo de uma variante.
routerAdd('POST', '/backend/v1/teste/texto', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const alvo = String(corpo.id || '')
  try {
    const v = $app.findRecordById('variantes', alvo)
    return e.json(200, {
      ok: true,
      id: v.id,
      status: v.getString('status'),
      gancho: v.getString('gancho'),
      texto: v.getString('texto'),
      hashtags: v.getString('hashtags'),
      formato: v.getString('formato'),
    })
  } catch (err) {
    return e.json(200, { ok: false, mensagem: 'Nao encontrei a variante.' })
  }
})

// Grava UM texto aprovado pelo Carlos, sem passar pela IA.
// Existe porque regenerar jogava fora o texto que ele já tinha aprovado.
routerAdd('POST', '/backend/v1/teste/gravar', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  try {
    const v = $app.findRecordById('variantes', String(corpo.id || ''))
    if (corpo.texto) v.set('texto', String(corpo.texto))
    if (corpo.gancho) v.set('gancho', String(corpo.gancho))
    if (corpo.hashtags !== undefined) v.set('hashtags', String(corpo.hashtags))
    if (corpo.status) v.set('status', String(corpo.status))
    $app.save(v)
    return e.json(200, { ok: true, id: v.id, status: v.getString('status') })
  } catch (err) {
    return e.json(200, { ok: false, mensagem: String(err).substring(0, 200) })
  }
})

// Apaga UMA variante pelo id.
routerAdd('POST', '/backend/v1/teste/apagar', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const alvo = String(corpo.id || '')
  if (alvo === '') return e.badRequestError('Informe o id.')
  try {
    $app.delete($app.findRecordById('variantes', alvo))
    return e.json(200, { ok: true, apagado: alvo })
  } catch (err) {
    return e.json(200, { ok: false, mensagem: String(err).substring(0, 160) })
  }
})
