// TEMPORARIA. Existe so para redefinir a senha do dono, porque o preview nao
// envia e-mail (SMTP so funciona em producao) e por isso o reset por e-mail
// nao serve aqui. Protegida por secret de uso unico; a rota e o secret sao
// apagados logo depois. Nenhuma senha passa por conversa.
routerAdd('POST', '/backend/v1/acesso/redefinir-temporario', (e) => {
  const body = e.requestInfo().body || {}
  let chave = ''
  try {
    chave = String($secrets.get('RESET_ONCE') || '')
  } catch (_) {
    chave = ''
  }
  if (!chave) return e.json(503, { ok: false, motivo: 'sem_secret' })
  if (String(body.chave || '') !== chave) return e.forbiddenError('Chave invalida.')

  const email = String(body.email || '')
    .trim()
    .toLowerCase()
  const senha = String(body.senha || '')
  if (senha.length < 8) return e.badRequestError('Senha curta.')

  let registro = null
  try {
    registro = $app.findAuthRecordByEmail('users', email)
  } catch (_) {
    return e.notFoundError('Conta nao encontrada.')
  }

  registro.setPassword(senha)
  registro.set('perfil_completo', true)
  $app.save(registro)

  return e.json(200, { ok: true, email: email, id: registro.id })
})
