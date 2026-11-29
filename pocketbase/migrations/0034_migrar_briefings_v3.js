// A 0032 e a 0033 nao copiaram porque, no JSVM do PocketBase, um campo JSON
// volta como ARRAY DE BYTES (objeto com chaves 0,1,2...), nao como objeto JS.
// Entao `antigo.laminas` era sempre undefined e a copia nunca acontecia.
//
// Aqui convertemos para texto e fazemos JSON.parse antes de mexer — e
// gravamos como texto JSON normalizado, que e o que o campo espera.
//
// Idempotente: nao sobrescreve um briefing novo que ja tenha laminas.
migrate(
  (app) => {
    function comoObjeto(valor) {
      if (valor === null || valor === undefined || valor === '') return null
      if (typeof valor === 'string') {
        if (valor.trim() === '') return null
        try {
          return JSON.parse(valor)
        } catch (_) {
          return null
        }
      }
      // Array de bytes vindo do JSONField.
      try {
        const texto = String(valor)
        if (texto.trim() === '') return null
        return JSON.parse(texto)
      } catch (_) {
        return null
      }
    }

    const todos = app.findRecordsByFilter('variantes', '', '', 2000, 0)
    for (let i = 0; i < todos.length; i++) {
      const rec = todos[i]

      const novo = comoObjeto(rec.get('briefing'))
      if (novo && novo.laminas && novo.laminas.length > 0) continue

      const antigo = comoObjeto(rec.get('briefing_carrossel'))
      if (!antigo) continue

      if (!antigo.formato) antigo.formato = rec.getString('formato') || 'carrossel'
      if (!antigo.tipo) {
        antigo.tipo = antigo.formato
      }
      if (!antigo.unidade) {
        antigo.unidade = antigo.laminas && antigo.laminas.length === 1 ? 'pecas' : 'laminas'
      }
      if (!antigo.saida) antigo.saida = '1080x1350'

      rec.set('briefing', antigo)
      app.save(rec)
    }
  },
  (app) => {
    // Reverter nao apaga: o dado antigo continua em briefing_carrossel.
  },
)
