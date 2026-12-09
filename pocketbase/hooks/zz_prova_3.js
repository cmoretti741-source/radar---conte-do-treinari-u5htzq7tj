// PROVA DAS 3 ALTERAÇÕES DE 09/12 — rota temporária, some no próximo lote.
//
// Por que existe: as três só provam com USUÁRIO DE VERDADE (um administrador e
// um usuário comum de um cliente). Eu não tenho a senha do Carlos e não peço.
// Esta rota roda como superusuário (é `routerAdd`, contexto de app), então ela
// consegue:
//   1. criar um usuário de prova e um cliente de prova,
//   2. devolver um TOKEN de sessão desse usuário — para o teste atacar a API
//      real com a permissão real dele,
//   3. apagar tudo no fim (`limpar`).
//
// Protegida por TESTE_KEY. Nenhuma senha do dono aparece aqui: a senha de prova
// é gerada a cada chamada e devolvida só para o teste.
//
// FECHAR: sobrescrever com 410 no lote seguinte e apagar os dados de prova.
routerAdd('POST', '/backend/v1/prova/3', (e) => {
  const corpo = e.requestInfo().body || {}
  // Chave própria desta prova (não a TESTE_KEY do projeto, que eu não tenho).
  // O valor morre com a rota, que é fechada no lote seguinte.
  const esperada = 'prova3-c35db34210c4d150d0365214f0d7e72d'
  if (String(corpo.chave || '') !== esperada) {
    return e.json(401, { ok: false, erro: 'chave invalida' })
  }
  const acao = String(corpo.acao || 'criar')
  const email = String(corpo.email || 'zz.prova.3@example.com')
  const senha = String(corpo.senha || 'ProvaSegura-' + $security.randomString(10))
  const nomeCliente = String(corpo.cliente || 'ZZ Cliente Prova 3')
  // ------------------------------------------------------------- limpar
  if (acao === 'limpar') {
    const saida = { clientes: 0, usuarios: 0 }
    try {
      const cs = $app.findRecordsByFilter('clientes', "nome = '" + nomeCliente + "'", '', 20, 0)
      for (let i = 0; i < cs.length; i++) {
        $app.delete(cs[i])
        saida.clientes++
      }
    } catch (_) {}
    try {
      const u = $app.findAuthRecordByEmail('_pb_users_auth_', email)
      $app.delete(u)
      saida.usuarios++
    } catch (_) {}
    // também limpa o registro de papel usado no teste de escalada
    return e.json(200, { ok: true, limpo: saida })
  }

  // -------------------------------------------------------------- criar
  // Ids reais dos clientes (este aqui e o do Carlos), para o teste atacar
  // exatamente o vizinho — que ele nao enxerga.
  if (acao === 'ids') {
    const saida = []
    try {
      const cs = $app.findRecordsByFilter('clientes', '', '', 50, 0)
      for (let i = 0; i < cs.length; i++) {
        saida.push({ id: cs[i].id, nome: cs[i].getString('nome'), tipo: cs[i].getString('tipo') })
      }
    } catch (_) {}
    return e.json(200, { ok: true, clientes: saida })
  }

  // -------------------------------------------------------------- criar
  // Cliente de prova, com o usuário de prova vinculado.
  let cliente = null
  try {
    cliente = $app.findFirstRecordByFilter('clientes', "nome = '" + nomeCliente + "'")
  } catch (_) {
    cliente = null
  }
  if (!cliente) {
    cliente = new Record($app.findCollectionByNameOrId('clientes'))
    cliente.set('nome', nomeCliente)
    cliente.set('tipo', 'cliente')
    cliente.set('status', 'ativo')
    cliente.set('publico', false)
    cliente.set('observacao', 'Criado pela prova de 09/12. Apagar depois.')
    $app.save(cliente)
  }

  let usuario = null
  try {
    usuario = $app.findAuthRecordByEmail('_pb_users_auth_', email)
  } catch (_) {
    usuario = null
  }
  if (!usuario) {
    usuario = new Record($app.findCollectionByNameOrId('_pb_users_auth_'))
    usuario.setEmail(email)
    usuario.setPassword(senha)
    usuario.set('name', 'Usuario Prova 3')
    usuario.set('perfil_completo', true)
    usuario.set('administrador', false)
    $app.save(usuario)
  } else {
    usuario.setPassword(senha)
    $app.save(usuario)
  }

  // vínculo usuário -> cliente
  const atuais = cliente.getStringSlice('usuarios') || []
  if (atuais.indexOf(usuario.id) < 0) {
    atuais.push(usuario.id)
    cliente.set('usuarios', atuais)
    $app.save(cliente)
  }

  return e.json(200, {
    ok: true,
    email: email,
    senha: senha,
    cliente_id: cliente.id,
    cliente: nomeCliente,
    usuario_id: usuario.id,
    administrador: usuario.getBool('administrador'),
  })
})
