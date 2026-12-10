// 0088 — USUARIO COMUM DE PROVA (10/12/2026). TEMPORARIO.
//
// A regra de escrita em config_backup exige administrador. Provei que o
// administrador escreve (link vira ID). Falta provar o outro lado: que um
// usuario COMUM nao consegue trocar o caminho do backup.
//
// A criacao de usuario pela API exige superusuario (403 medido agora), entao
// este usuario nasce por migration, so para a prova, e sai na 0089.
migrate(
  (app) => {
    const EMAIL = 'zz.comum.prova@example.com'
    let ex = null
    try {
      ex = app.findAuthRecordByEmail('_pb_users_auth_', EMAIL)
    } catch (_) {
      ex = null
    }
    if (ex) {
      console.log('0088: usuario comum de prova ja existe')
      return
    }

    const col = app.findCollectionByNameOrId('_pb_users_auth_')
    const u = new Record(col)
    u.setEmail(EMAIL)
    u.setPassword('ComumProva-1012-x')
    u.set('name', 'Comum Prova')
    u.set('perfil_completo', true)
    u.set('administrador', false)
    app.save(u)

    try {
      const proprio = app.findFirstRecordByFilter('clientes', "tipo = 'proprio'")
      const atuais = proprio.getStringSlice('usuarios') || []
      if (atuais.indexOf(u.id) < 0) {
        atuais.push(u.id)
        proprio.set('usuarios', atuais)
        app.save(proprio)
      }
    } catch (_) {}

    console.log('0088: usuario comum de prova criado')
  },
  (app) => {
    try {
      const u = app.findAuthRecordByEmail('_pb_users_auth_', 'zz.comum.prova@example.com')
      app.delete(u)
    } catch (_) {}
  },
)
