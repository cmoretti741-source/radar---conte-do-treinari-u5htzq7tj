// M2 — LIMPEZA DA PROVA (o teste passou; isto apaga o que existia só para ele).
//
// Apaga, nesta ordem e só o que a prova criou:
//   1. as notícias de teste (marcadas pela URL exemplo.invalid)
//   2. o "Cliente Teste Isolamento"
//   3. os dois usuários de prova
//
// NÃO toca em nada da Treinari. A verificação final imprime a contagem do
// que sobrou, para eu conferir que o dado real está intacto.
migrate(
  (app) => {
    // 1. notícias de prova
    let apagadas = 0
    try {
      const ns = app.findRecordsByFilter('noticias', "url ~ 'exemplo.invalid'", '', 100, 0)
      for (let i = 0; i < ns.length; i++) {
        try {
          app.delete(ns[i])
          apagadas++
        } catch (_) {}
      }
    } catch (_) {}
    console.log('m2-limpeza: noticias de prova apagadas = ' + apagadas)

    // 2. cliente de prova
    try {
      const c = app.findFirstRecordByFilter('clientes', "nome = 'Cliente Teste Isolamento'")
      app.delete(c)
      console.log('m2-limpeza: cliente de prova apagado')
    } catch (_) {
      console.log('m2-limpeza: cliente de prova nao existia')
    }

    // 3. usuários de prova
    const emails = ['teste-m2@example.invalid', 'teste-treinari@example.invalid']
    for (let i = 0; i < emails.length; i++) {
      try {
        const u = app.findAuthRecordByEmail('_pb_users_auth_', emails[i])
        app.delete(u)
        console.log('m2-limpeza: usuario ' + emails[i] + ' apagado')
      } catch (_) {}
    }

    // conferência: o que sobrou
    try {
      const cs = app.findRecordsByFilter('clientes', '', '', 100, 0)
      const ns = app.findRecordsByFilter('noticias', '', '', 500, 0)
      const vs = app.findRecordsByFilter('variantes', '', '', 500, 0)
      const us = app.findRecordsByFilter('_pb_users_auth_', '', '', 100, 0)
      console.log(
        'm2-limpeza: restaram clientes=' +
          cs.length +
          ' noticias=' +
          ns.length +
          ' variantes=' +
          vs.length +
          ' usuarios=' +
          us.length,
      )
      for (let i = 0; i < cs.length; i++) {
        console.log(
          '  cliente: ' +
            cs[i].getString('nome') +
            ' | usuarios=' +
            cs[i].getStringSlice('usuarios').length,
        )
      }
    } catch (e) {
      console.log('m2-limpeza: conferencia falhou -> ' + e)
    }
  },
  (app) => {
    // Nada a reverter: limpeza não deixa estado.
  },
)
