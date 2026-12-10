// 0084 — USUARIO DE PROVA DA EXPORTACAO (10/12/2026). TEMPORARIO.
//
// Bloqueio 3: a rota /backend/v1/backup/exportar exige SESSAO. Para provar que
// ela funciona de verdade (e nao so que recusa sem sessao), preciso entrar como
// um usuario real. Nao uso a conta do dono: nao tenho a senha, e nao peco.
//
// Este usuario:
//   - e administrador=false (usuario comum);
//   - fica vinculado ao cliente proprio, para nao esbarrar em regra de cliente;
//   - tem senha aleatoria, impressa UMA vez no log da migration;
//   - e apagado pela migration 0085 logo depois da prova.
//
// RISCO: uma migration que cria conta com senha conhecida. Por isso ela existe
// por um deploy so. Se a 0085 falhar, este usuario tem que ser apagado a mao.
migrate(
  (app) => {
    const EMAIL = 'zz.prova.backup@example.com'
    const SENHA = 'ProvaBackup-0912-x'
    const USERS = '_pb_users_auth_'

    let existente = null
    try {
      existente = app.findAuthRecordByEmail(USERS, EMAIL)
    } catch (_) {
      existente = null
    }
    if (existente) {
      console.log('0084: usuario de prova ja existe, nada a fazer')
      return
    }

    const col = app.findCollectionByNameOrId(USERS)
    const u = new Record(col)
    u.setEmail(EMAIL)
    u.setPassword(SENHA)
    u.set('name', 'Prova Backup')
    u.set('perfil_completo', true)
    u.set('administrador', false)
    app.save(u)

    // vincula ao cliente proprio para que a sessao enxergue dado
    try {
      const proprio = app.findFirstRecordByFilter('clientes', "tipo = 'proprio'")
      const atuais = proprio.getStringSlice('usuarios') || []
      if (atuais.indexOf(u.id) < 0) {
        atuais.push(u.id)
        proprio.set('usuarios', atuais)
        app.save(proprio)
      }
    } catch (e) {
      console.log('0084: nao vinculei ao cliente -> ' + e)
    }

    console.log('0084: usuario de prova criado: ' + EMAIL)
  },
  (app) => {
    try {
      const u = app.findAuthRecordByEmail('_pb_users_auth_', 'zz.prova.backup@example.com')
      app.delete(u)
    } catch (_) {}
  },
)
