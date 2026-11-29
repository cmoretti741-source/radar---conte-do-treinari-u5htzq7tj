// Skill do tipo de criativo e "Instrucoes para o criativo" da variante.
//
//  - tipos_criativo.skill: texto de referencia que a geracao do criativo deve
//    aplicar sempre que um criativo daquele tipo for gerado.
//  - variantes.instrucoes_criativo: preenchido no evento de aprovacao com o
//    valor da skill do tipo vinculado (hook aprovar_variante). Variantes
//    antigas ficam com o campo vazio — so aprovacao nova preenche.
//
// Idempotente: so adiciona o campo se ele ainda nao existir.
migrate(
  (app) => {
    const tipos = app.findCollectionByNameOrId('tipos_criativo')
    if (!tipos.fields.getByName('skill')) {
      tipos.fields.add(new TextField({ name: 'skill', maxSize: 6000 }))
      app.save(tipos)
    }

    const variantes = app.findCollectionByNameOrId('variantes')
    if (!variantes.fields.getByName('instrucoes_criativo')) {
      variantes.fields.add(new TextField({ name: 'instrucoes_criativo', maxSize: 6000 }))
      app.save(variantes)
    }
  },
  (app) => {
    const tipos = app.findCollectionByNameOrId('tipos_criativo')
    if (tipos.fields.getByName('skill')) {
      tipos.fields.removeByName('skill')
      app.save(tipos)
    }
    const variantes = app.findCollectionByNameOrId('variantes')
    if (variantes.fields.getByName('instrucoes_criativo')) {
      variantes.fields.removeByName('instrucoes_criativo')
      app.save(variantes)
    }
  },
)
