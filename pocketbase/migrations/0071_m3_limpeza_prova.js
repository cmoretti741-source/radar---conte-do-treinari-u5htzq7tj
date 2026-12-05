// M3 — LIMPEZA DA PROVA. Apaga só o que a prova criou.
//
// Não toca em dado real. A conferência final imprime o que sobrou para eu ver
// que a Treinari continua com o volume de antes.
migrate(
  (app) => {
    // 1. variante de prova e o arquivo dela
    let apagada = false
    try {
      const v = app.findFirstRecordByFilter('variantes', "gancho = 'PROVA M3 ARQUIVO PROTEGIDO'")
      app.delete(v)
      apagada = true
    } catch (_) {}
    console.log('m3-limpeza: variante de prova apagada = ' + apagada)

    // 2. usuário de prova
    try {
      const u = app.findAuthRecordByEmail('_pb_users_auth_', 'prova-m3@example.invalid')
      app.delete(u)
      console.log('m3-limpeza: usuario de prova apagado')
    } catch (_) {}

    // 3. fecha as rotas de prova sobrescrevendo os hooks? — não: hooks não são
    //    apagados por migration. As rotas foram fechadas em 410 por
    //    sobrescrita do arquivo (regra do projeto: nunca apagar hook).

    // 4. conferência
    try {
      const ns = app.findRecordsByFilter('noticias', '', '', 500, 0)
      const vs = app.findRecordsByFilter('variantes', '', '', 500, 0)
      const us = app.findRecordsByFilter('_pb_users_auth_', '', '', 100, 0)
      console.log(
        'm3-limpeza: restaram noticias=' +
          ns.length +
          ' variantes=' +
          vs.length +
          ' usuarios=' +
          us.length,
      )
    } catch (e) {
      console.log('m3-limpeza: conferencia falhou -> ' + e)
    }
  },
  (app) => {},
)
