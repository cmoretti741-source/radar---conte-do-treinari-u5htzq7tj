// USUÁRIO TEMPORÁRIO PARA A PROVA DA M3 — apagado pela 0071.
//
// Sem ele eu só conseguiria provar a metade da história (anônimo recusado).
// Com ele, provo a outra metade: quem é do cliente ABRE o arquivo protegido.
migrate(
  (app) => {
    let treinari = null
    try {
      treinari = app.findFirstRecordByFilter('clientes', "tipo = 'proprio'")
    } catch (_) {
      console.log('m3-prova: sem cliente proprio')
      return
    }

    const email = 'prova-m3@example.invalid'
    let u = null
    try {
      u = app.findAuthRecordByEmail('_pb_users_auth_', email)
    } catch (_) {
      u = null
    }
    if (!u) {
      let senha = ''
      try {
        senha = String($secrets.get('M3_SENHA_PROVA') || '')
      } catch (_) {
        senha = ''
      }
      if (!senha) senha = $security.randomString(24)
      u = new Record(app.findCollectionByNameOrId('_pb_users_auth_'))
      u.setEmail(email)
      u.setPassword(senha)
      u.set('name', 'Prova M3')
      u.set('perfil_completo', true)
      app.save(u)
      console.log('m3-prova: usuario temporario criado')
    }

    let atuais = treinari.getStringSlice('usuarios') || []
    if (atuais.indexOf(u.id) < 0) {
      atuais.push(u.id)
      treinari.set('usuarios', atuais)
      app.save(treinari)
      console.log('m3-prova: vinculado a Treinari')
    }
  },
  (app) => {
    try {
      const u = app.findAuthRecordByEmail('_pb_users_auth_', 'prova-m3@example.invalid')
      app.delete(u)
    } catch (_) {}
  },
)
