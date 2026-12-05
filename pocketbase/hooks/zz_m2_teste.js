// TEMPORÁRIO — prova da M2. Será fechado em 410 no mesmo dia.
//
// Cria um usuário de teste vinculado ao "Cliente Teste Isolamento" e devolve
// as credenciais para eu entrar pela API e conferir o isolamento. A senha é
// aleatória e nasce aqui; não fica em código nem em memória.
routerAdd('POST', '/backend/v1/m2/teste', (e) => {
  let chave = ''
  try {
    chave = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    chave = ''
  }
  const body = e.requestInfo().body || {}
  const recebida = String(body.chave || e.request.header.get('X-Radar-Key') || '')
  if (!chave || recebida !== chave) {
    return e.unauthorizedError('Chave invalida.')
  }

  // cliente de prova
  let cliente = null
  try {
    cliente = $app.findFirstRecordByFilter('clientes', "nome = 'Cliente Teste Isolamento'")
  } catch (_) {
    return e.json(200, { ok: false, mensagem: 'Cliente de teste nao existe.' })
  }

  const email = 'teste-m2@example.invalid'
  let usuario = null
  try {
    usuario = $app.findAuthRecordByEmail('_pb_users_auth_', email)
  } catch (_) {
    usuario = null
  }

  let senha = ''
  if (!usuario) {
    senha = $security.randomString(24)
    usuario = new Record($app.findCollectionByNameOrId('_pb_users_auth_'))
    usuario.setEmail(email)
    usuario.setPassword(senha)
    usuario.set('name', 'Usuario Teste M2')
    usuario.set('perfil_completo', true)
    $app.save(usuario)
  } else {
    // ja existe: redefine para uma senha nova desta rodada
    senha = $security.randomString(24)
    usuario.setPassword(senha)
    $app.save(usuario)
  }

  // vincula SÓ ao cliente de teste
  let atuais = cliente.getStringSlice('usuarios') || []
  if (atuais.indexOf(usuario.id) < 0) {
    atuais.push(usuario.id)
    cliente.set('usuarios', atuais)
    $app.save(cliente)
  }

  return e.json(200, {
    ok: true,
    email: email,
    senha: senha,
    cliente_teste: cliente.id,
    usuario: usuario.id,
  })
})
