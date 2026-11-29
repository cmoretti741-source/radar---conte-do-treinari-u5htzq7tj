// A 0032 tentou filtrar com "briefing_carrossel != ''", que o PocketBase nao
// aplica a campo JSON: o filtro nao casou nenhum registro e a copia nao
// aconteceu. Aqui percorremos TODAS as variantes e copiamos em JS, sem filtro
// de valor — a quantidade e pequena e o resultado e verificavel.
//
// Idempotente: nao sobrescreve um briefing novo que ja exista.
migrate(
  (app) => {
    const todos = app.findRecordsByFilter('variantes', '', '', 2000, 0)
    for (let i = 0; i < todos.length; i++) {
      const rec = todos[i]
      const antigo = rec.get('briefing_carrossel')
      if (!antigo || typeof antigo !== 'object') continue

      const atual = rec.get('briefing')
      if (atual && typeof atual === 'object' && atual.laminas) continue

      let copia = antigo
      if (!copia.formato) {
        copia = Object.assign({}, copia, { formato: rec.getString('formato') || 'carrossel' })
      }
      rec.set('briefing', copia)
      app.save(rec)
    }
  },
  (app) => {
    // Reverter nao apaga: o dado antigo continua em briefing_carrossel.
  },
)
