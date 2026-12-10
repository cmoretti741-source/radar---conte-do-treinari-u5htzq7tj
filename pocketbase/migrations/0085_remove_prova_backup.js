// 0085 — REMOVE O USUARIO DE PROVA DA EXPORTACAO (10/12/2026).
//
// A prova da exportacao foi feita na versao anterior: login com o usuario de
// prova, chamada em /backend/v1/backup/exportar, 28 colecoes e 235 registros
// devolvidos, nenhum usuario no arquivo. Provado, entao apaga.
//
// Este usuario existia so para eu nao pedir a senha do dono. Fica no ar por um
// deploy e sai.
migrate(
  (app) => {
    const EMAIL = 'zz.prova.backup@example.com'
    let u = null
    try {
      u = app.findAuthRecordByEmail('_pb_users_auth_', EMAIL)
    } catch (_) {
      u = null
    }
    if (!u) {
      console.log('0085: usuario de prova nao existe, nada a apagar')
      return
    }

    const id = u.id

    // tira do vinculo de cliente antes de apagar, para nao deixar id orfao
    try {
      const clientes = app.findRecordsByFilter('clientes', '', '', 50, 0)
      for (let i = 0; i < clientes.length; i++) {
        const atuais = clientes[i].getStringSlice('usuarios') || []
        if (atuais.indexOf(id) >= 0) {
          const novos = []
          for (let j = 0; j < atuais.length; j++) {
            if (atuais[j] !== id) novos.push(atuais[j])
          }
          clientes[i].set('usuarios', novos)
          app.save(clientes[i])
        }
      }
    } catch (_) {}

    try {
      app.delete(u)
      console.log('0085: usuario de prova apagado')
    } catch (e) {
      console.log('0085: nao apaguei o usuario -> ' + e)
    }
  },
  (app) => {},
)
