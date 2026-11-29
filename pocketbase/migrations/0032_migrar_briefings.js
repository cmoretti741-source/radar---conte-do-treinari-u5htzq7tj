// Move o briefing ja gravado de "briefing_carrossel" para o campo novo
// "briefing". Ninguem perde o que ja foi montado: os 12 carrosseis gerados ate
// 29/11 continuam com a mesma estrutura, so o nome do campo muda.
//
// O campo antigo NAO e apagado aqui — fica como copia de seguranca. Uma
// migracao posterior pode removê-lo quando o Carlos confirmar que esta tudo bem.
migrate(
  (app) => {
    const variantes = app.findCollectionByNameOrId('variantes')
    const registros = app.findRecordsByFilter('variantes', "briefing_carrossel != ''", '', 500, 0)

    for (let i = 0; i < registros.length; i++) {
      const rec = registros[i]
      const antigo = rec.get('briefing_carrossel')
      if (!antigo) continue
      const atual = rec.get('briefing')
      // Nao sobrescreve um briefing novo ja editado.
      if (atual && typeof atual === 'object' && atual.laminas) continue

      // Garante que o campo generico carrega o formato, que o motor antigo
      // nao gravava em todos os casos.
      let copia = antigo
      if (typeof copia === 'object' && !copia.formato) {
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
