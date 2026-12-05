// USUÁRIO DE PROVA DA M2 — criado por migration, apagado pela 0065.
//
// Por que por migration e não por rota: eu não tenho a TESTE_KEY em mãos, e
// uma rota de teste aberta é mais risco que o próprio teste. A migration roda
// como superusuário e não precisa de chave.
//
// A senha vem de $secrets.get('M2_SENHA_TESTE'); se o secret não existir, o
// usuário é criado com senha aleatória e o teste de login não roda — nesse caso
// a prova fica pela via anônima (0 registros) e pelo filtro de regra.
migrate(
  (app) => {
    let cliente = null
    try {
      cliente = app.findFirstRecordByFilter('clientes', "nome = 'Cliente Teste Isolamento'")
    } catch (_) {
      console.log('m2-teste: cliente de teste nao existe, nada a fazer')
      return
    }

    const email = 'teste-m2@example.invalid'
    let usuario = null
    try {
      usuario = app.findAuthRecordByEmail('_pb_users_auth_', email)
    } catch (_) {
      usuario = null
    }

    let senha = ''
    try {
      senha = String($secrets.get('M2_SENHA_TESTE') || '')
    } catch (_) {
      senha = ''
    }
    if (!senha) senha = $security.randomString(24)

    if (!usuario) {
      usuario = new Record(app.findCollectionByNameOrId('_pb_users_auth_'))
      usuario.setEmail(email)
      usuario.setPassword(senha)
      usuario.set('name', 'Usuario Teste M2')
      usuario.set('perfil_completo', true)
      app.save(usuario)
      console.log('m2-teste: usuario de prova criado')
    }

    let atuais = cliente.getStringSlice('usuarios') || []
    if (atuais.indexOf(usuario.id) < 0) {
      atuais.push(usuario.id)
      cliente.set('usuarios', atuais)
      app.save(cliente)
      console.log('m2-teste: usuario vinculado somente ao cliente de teste')
    }
  },
  (app) => {
    try {
      const u = app.findAuthRecordByEmail('_pb_users_auth_', 'teste-m2@example.invalid')
      app.delete(u)
    } catch (_) {}
  },
)
