// 0091 — LIMPEZA DO USUARIO DE CONFERENCIA VISUAL (10/12/2026).
//
// zz.tela.backup@example.com existiu so para eu conferir a aba Backup
// renderizada em producao e testar o "Salvar caminho" pela tela.
//
// Resultado ja registrado: a aba apareceu, o link veio preenchido, o campo
// mostrou "Pasta reconhecida", o botao salvou e o banco ficou com o link e o
// ID corretos. Sai agora.
migrate(
  (app) => {
    const EMAIL = 'zz.tela.backup@example.com'
    let u = null
    try {
      u = app.findAuthRecordByEmail('_pb_users_auth_', EMAIL)
    } catch (_) {
      u = null
    }
    if (!u) {
      console.log('0091: usuario de conferencia nao existe')
      return
    }
    const id = u.id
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
      console.log('0091: usuario de conferencia apagado')
    } catch (e) {
      console.log('0091: nao apaguei -> ' + e)
    }
  },
  (app) => {},
)
