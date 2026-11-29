// O campo skill (e instrucoes_criativo) foi criado com a propriedade errada
// (maxSize, que o TextField ignora), entao o PocketBase aplicou o limite
// padrao de 5000 caracteres — e o salvamento da skill na Configuracao voltava
// 400 sem mostrar o motivo. Corrige o limite para 20000 caracteres, que
// comporta a skill completa de um tipo de criativo.
//
// Idempotente: so toca no campo se o limite atual for menor que 20000.
migrate(
  (app) => {
    const tipos = app.findCollectionByNameOrId('tipos_criativo')
    const skill = tipos.fields.getByName('skill')
    if (skill && skill.max < 20000) {
      skill.max = 20000
      app.save(tipos)
    }

    const variantes = app.findCollectionByNameOrId('variantes')
    const instrucoes = variantes.fields.getByName('instrucoes_criativo')
    if (instrucoes && instrucoes.max < 20000) {
      instrucoes.max = 20000
      app.save(variantes)
    }
  },
  (app) => {
    const tipos = app.findCollectionByNameOrId('tipos_criativo')
    const skill = tipos.fields.getByName('skill')
    if (skill && skill.max > 5000) {
      skill.max = 5000
      app.save(tipos)
    }

    const variantes = app.findCollectionByNameOrId('variantes')
    const instrucoes = variantes.fields.getByName('instrucoes_criativo')
    if (instrucoes && instrucoes.max > 5000) {
      instrucoes.max = 5000
      app.save(variantes)
    }
  },
)
