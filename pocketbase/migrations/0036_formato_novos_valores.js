// `formato` da variante era um select com 4 valores fixos (reel, carrossel,
// estatico, artigo). Mas existem 6 tipos de criativo cadastrados — "filme 3s +
// carrossel" e "outdoor com voz" nao tinham valor valido para gravar, e a
// criacao falhava com "formato: Invalid value".
//
// O campo formato passa a aceitar os dois. O vinculo real com o tipo continua
// sendo `tipo_criativo` (relacao); `formato` e o rotulo curto.
migrate(
  (app) => {
    const variantes = app.findCollectionByNameOrId('variantes')
    const campo = variantes.fields.getByName('formato')
    if (!campo) return

    const valores = campo.values || []
    let mudou = false
    if (valores.indexOf('filme') < 0) {
      valores.push('filme')
      mudou = true
    }
    if (valores.indexOf('outdoor') < 0) {
      valores.push('outdoor')
      mudou = true
    }
    if (mudou) {
      campo.values = valores
      app.save(variantes)
    }
  },
  (app) => {
    const variantes = app.findCollectionByNameOrId('variantes')
    const campo = variantes.fields.getByName('formato')
    if (!campo) return
    campo.values = ['reel', 'carrossel', 'estatico', 'artigo']
    app.save(variantes)
  },
)
