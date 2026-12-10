// 0089 — LIMPEZA DOS USUARIOS DE PROVA (10/12/2026).
//
// Saem os dois que existiram so para a prova da configuracao de backup:
//   - zz.prova.backup2@example.com  (administrador, provou que grava e extrai o ID)
//   - zz.comum.prova@example.com    (comum, provou que NAO grava)
//
// Resultado ja registrado: administrador grava link e ID; comum le mas recebe
// 404 ao alterar e 400 ao criar; e o caminho ficou intacto depois da tentativa.
migrate(
  (app) => {
    const EMAILS = ['zz.prova.backup2@example.com', 'zz.comum.prova@example.com']

    for (let i = 0; i < EMAILS.length; i++) {
      let u = null
      try {
        u = app.findAuthRecordByEmail('_pb_users_auth_', EMAILS[i])
      } catch (_) {
        u = null
      }
      if (!u) {
        console.log('0089: ' + EMAILS[i] + ' nao existe')
        continue
      }
      const id = u.id

      // sai do vinculo de cliente antes de apagar, para nao deixar id orfao
      try {
        const clientes = app.findRecordsByFilter('clientes', '', '', 50, 0)
        for (let c = 0; c < clientes.length; c++) {
          const atuais = clientes[c].getStringSlice('usuarios') || []
          if (atuais.indexOf(id) >= 0) {
            const novos = []
            for (let j = 0; j < atuais.length; j++) {
              if (atuais[j] !== id) novos.push(atuais[j])
            }
            clientes[c].set('usuarios', novos)
            app.save(clientes[c])
          }
        }
      } catch (_) {}

      try {
        app.delete(u)
        console.log('0089: apagado ' + EMAILS[i])
      } catch (e) {
        console.log('0089: nao apaguei ' + EMAILS[i] + ' -> ' + e)
      }
    }
  },
  (app) => {},
)
