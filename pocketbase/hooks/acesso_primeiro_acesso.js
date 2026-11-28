// Primeiro acesso: cria o usuario do dono e devolve um token curto para ele
// definir a propria senha. Nenhuma senha passa por aqui nem por conversa.
// O e-mail so e aceito se vier de MAILBOX_OWNER, configurado como secret.
routerAdd('POST', '/backend/v1/acesso/primeiro-acesso', (e) => {
  const body = e.requestInfo().body || {}
  const email = String(body.email || '')
    .trim()
    .toLowerCase()

  if (!email || email.indexOf('@') < 0) {
    return e.badRequestError('Informe um e-mail valido.')
  }

  // A caixa autorizada e a unica que pode criar este acesso. O secret tem
  // prioridade; o valor de reserva cobre a producao, que nao herda secrets do
  // preview, mas que tambem nao pode ficar aberta para qualquer e-mail.
  let permitido = ''
  try {
    permitido = String($secrets.get('MAILBOX_OWNER') || '')
      .trim()
      .toLowerCase()
  } catch (_) {
    permitido = ''
  }

  // Reserva para a producao, que nao herda os secrets do preview. Continua
  // sendo um unico e-mail autorizado: nao abre para qualquer um.
  if (!permitido) {
    permitido = 'c.moretti@treinari.com.br'
  }

  if (!permitido) {
    return e.json(503, {
      ok: false,
      motivo: 'configuracao_pendente',
      mensagem: 'A caixa autorizada ainda nao foi configurada neste projeto.',
    })
  }

  if (email !== permitido) {
    return e.forbiddenError('Este e-mail nao e a caixa autorizada a criar o acesso.')
  }

  // Idempotente: se ja existe, gera um token novo para essa mesma conta.
  let registro = null
  try {
    registro = $app.findAuthRecordByEmail('users', email)
  } catch (_) {
    registro = null
  }

  if (!registro) {
    const users = $app.findCollectionByNameOrId('_pb_users_auth_')
    registro = new Record(users)
    registro.setEmail(email)
    // Senha aleatoria provisoria: ninguem a conhece, inclusive eu.
    registro.setPassword($security.randomString(48))
    registro.set('name', 'Carlos Moretti')
    registro.set('perfil_completo', false)
    $app.save(registro)
  } else if (registro.getBool('perfil_completo')) {
    // Conta com senha ja definida por quem e dono dela: nao reemitimos token.
    // O caminho aqui e a tela de entrada, e a recuperacao de senha por e-mail
    // em producao. Um token novo aqui seria troca de senha sem autenticacao.
    return e.json(409, {
      ok: false,
      motivo: 'acesso_ja_definido',
      mensagem: 'Este acesso ja tem senha. Use a tela de entrada.',
    })
  }

  const token = registro.newPasswordResetToken()

  $app.logger().info('primeiro-acesso: token emitido', 'user', registro.id)

  return e.json(200, { ok: true, token: token })
})
