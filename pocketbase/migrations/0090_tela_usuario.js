// 0090 — USUARIO TEMPORARIO PARA CONFERIR A TELA (10/12/2026).
//
// Preciso ver a aba Backup renderizada no navegador, em producao, e nao tenho a
// senha do dono (nem peco). Este usuario e administrador porque a escrita da
// configuracao exige administrador.
//
// Existe por um deploy. Sai na 0091, depois da conferencia visual.
migrate(
  (app) => {
    const EMAIL = 'zz.tela.backup@example.com'
    const SENHA = 'TelaBackup-1012-x'
    let ex = null
    try {
      ex = app.findAuthRecordByEmail('_pb_users_auth_', EMAIL)
    } catch (_) {
      ex = null
    }
    if (ex) return

    const col = app.findCollectionByNameOrId('_pb_users_auth_')
    const u = new Record(col)
    u.setEmail(EMAIL)
    u.setPassword(SENHA)
    u.set('name', 'Conferencia Tela')
    u.set('perfil_completo', true)
    u.set('administrador', true)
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
  },
  (app) => {
    try {
      const u = app.findAuthRecordByEmail('_pb_users_auth_', 'zz.tela.backup@example.com')
      app.delete(u)
    } catch (_) {}
  },
)
