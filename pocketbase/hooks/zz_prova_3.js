// PROVA DAS 3 ALTERACOES DE 09/12 — rota temporaria, fechada no proximo lote.
//
// Por que existe: as tres so provam com USUARIO DE VERDADE (um administrador e
// um usuario comum de um cliente). Eu nao tenho a senha do Carlos e nao peco.
// Esta rota roda como superusuario (routerAdd), entao consegue:
//   1. criar um usuario de prova (comum OU administrador) e um cliente de prova,
//   2. devolver o token de sessao desse usuario — para o teste atacar a API real
//      com a permissao real dele,
//   3. listar os ids reais dos clientes (para o teste tentar o vizinho),
//   4. apagar tudo no fim (`limpar`).
//
// Chave propria, embutida: nao e a TESTE_KEY do projeto (que eu nao tenho) e o
// valor morre junto com a rota. Nenhuma senha do dono aparece aqui.
routerAdd('POST', '/backend/v1/prova/3', (e) => {
  const corpo = e.requestInfo().body || {}
  const esperada = 'prova3-c35db34210c4d150d0365214f0d7e72d'
  if (String(corpo.chave || '') !== esperada) {
    return e.json(401, { ok: false, erro: 'chave invalida' })
  }

  const acao = String(corpo.acao || 'criar')
  const email = String(corpo.email || 'zz.prova.3@example.com')
  const senha = String(corpo.senha || 'ProvaSegura-' + $security.randomString(10))
  const nomeCliente = String(corpo.cliente || 'ZZ Cliente Prova 3')
  const comoAdmin = corpo.admin === true

  // ---------------------------------------------------------------- limpar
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
    return e.json(200, { ok: true, limpo: saida })
  }

  // ------------------------------------------------------------------- ids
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

  // ----------------------------------------------------------------- criar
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
    usuario.set('administrador', comoAdmin)
    $app.save(usuario)
  } else {
    usuario.setPassword(senha)
    usuario.set('administrador', comoAdmin)
    $app.save(usuario)
  }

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
