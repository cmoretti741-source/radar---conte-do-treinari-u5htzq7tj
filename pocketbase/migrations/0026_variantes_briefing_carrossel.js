// Briefing de carrossel: guarda slide por slide como o carrossel sera montado,
// para o Carlos levar ao Higgsfield. Texto JSON, sem schema rigido — a estrutura
// muda conforme o modelo de carrossel (antes/depois, lista, mito x verdade).
migrate(
  (app) => {
    const variantes = app.findCollectionByNameOrId('variantes')
    variantes.fields.add(
      new JSONField({
        name: 'briefing_carrossel',
        maxSize: 200000,
      }),
    )
    app.save(variantes)
  },
  (app) => {
    const variantes = app.findCollectionByNameOrId('variantes')
    variantes.fields.removeByName('briefing_carrossel')
    app.save(variantes)
  },
)
