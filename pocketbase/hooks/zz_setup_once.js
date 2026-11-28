// TEMPORARIO — uso unico. Define a senha do dono a partir de um secret e depois
// e removido junto com o secret. Existe porque a conta foi criada com senha
// aleatoria e ninguem a conhecia: sem isso o primeiro acesso fica em beco sem saida.
routerAdd('POST', '/backend/v1/acesso/definir-senha-inicial', (e) => {
  const body = e.requestInfo().body || {}
  const email = String(body.email || '')
    .trim()
    .toLowerCase()

  let senha = ''
  try {
    senha = String($secrets.get('SETUP_ONCE') || '')
  } catch (_) {
    senha = ''
  }
  if (!senha) {
    return e.json(404, { ok: false, mensagem: 'Configuracao de uso unico ja consumida.' })
  }

  let registro
  try {
    registro = $app.findAuthRecordByEmail('users', email)
  } catch (_) {
    return e.notFoundError('Conta nao encontrada.')
  }

  registro.setPassword(senha)
  registro.set('perfil_completo', true)
  $app.save(registro)

  return e.json(200, { ok: true, id: registro.id, email: registro.email() })
})
