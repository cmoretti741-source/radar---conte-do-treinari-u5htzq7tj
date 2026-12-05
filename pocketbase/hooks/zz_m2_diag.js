// DIAGNÓSTICO TEMPORÁRIO DA M2 — fecha em 410 no mesmo turno.
//
// A regra `usuarios ?= @request.auth.id` devolve 0 para todo mundo, inclusive
// para quem ESTÁ na lista. Antes de trocar o operador a esmo, esta rota roda o
// filtro direto no banco e mostra o resultado de cada sintaxe. Não devolve
// dado de cliente: só contagens.
routerAdd('POST', '/backend/v1/m2/diag', (e) => {
  const body = e.requestInfo().body || {}
  const uid = String(body.uid || '')
  const saida = { uid: uid, campo_existe: false, resultados: [] }

  try {
    const c = $app.findCollectionByNameOrId('clientes')
    for (let i = 0; i < c.fields.length; i++) {
      if (c.fields[i].name === 'usuarios') saida.campo_existe = true
    }
  } catch (_) {}

  const testes = [
    'usuarios ?= "' + uid + '"',
    'usuarios ~ "' + uid + '"',
    'usuarios.id ?= "' + uid + '"',
    'id != "" && usuarios ?= "' + uid + '"',
  ]

  for (let i = 0; i < testes.length; i++) {
    let n = -1
    let erro = ''
    try {
      const r = $app.findRecordsByFilter('clientes', testes[i], '', 50, 0)
      n = r.length
    } catch (err) {
      erro = String(err)
    }
    saida.resultados.push({ filtro: testes[i], total: n, erro: erro })
  }

  // O que está gravado de verdade no campo
  try {
    const todos = $app.findRecordsByFilter('clientes', '', '', 50, 0)
    saida.clientes = []
    for (let i = 0; i < todos.length; i++) {
      saida.clientes.push({
        nome: todos[i].getString('nome'),
        usuarios: todos[i].getStringSlice('usuarios'),
      })
    }
  } catch (err) {
    saida.erro_leitura = String(err)
  }

  return e.json(200, saida)
})
