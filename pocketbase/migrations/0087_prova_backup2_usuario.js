// 0087 — USUARIO DE PROVA (10/12/2026). TEMPORARIO, apagado pela 0088.
//
// Preciso provar em producao que a aba Backup grava o caminho e que o hook
// extrai o ID do link. Para isso preciso de sessao. Nao uso a conta do dono:
// nao tenho a senha, e nao peco.
//
// Este usuario e administrador porque a escrita em config_backup exige
// administrador — e e justamente essa regra que quero provar.
//
// Existe por um deploy so.
migrate(
  (app) => {
    const EMAIL = 'zz.prova.backup2@example.com'
    const SENHA = 'ProvaBackup-1012-x'
    const USERS = '_pb_users_auth_'

    let existente = null
    try {
      existente = app.findAuthRecordByEmail(USERS, EMAIL)
    } catch (_) {
      existente = null
    }
    if (existente) {
      console.log('0087: usuario de prova ja existe')
      return
    }

    const col = app.findCollectionByNameOrId(USERS)
    const u = new Record(col)
    u.setEmail(EMAIL)
    u.setPassword(SENHA)
    u.set('name', 'Prova Backup 2')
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
    } catch (e) {
      console.log('0087: nao vinculei ao cliente -> ' + e)
    }

    console.log('0087: usuario de prova criado: ' + EMAIL)
  },
  (app) => {
    try {
      const u = app.findAuthRecordByEmail('_pb_users_auth_', 'zz.prova.backup2@example.com')
      app.delete(u)
    } catch (_) {}
  },
)
