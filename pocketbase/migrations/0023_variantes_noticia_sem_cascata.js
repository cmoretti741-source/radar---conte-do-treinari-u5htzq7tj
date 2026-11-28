// O campo variantes.noticia estava com cascadeDelete = true: apagar uma noticia
// apagaria em cascata TODAS as variantes dela, inclusive as ja aprovadas e as ja
// publicadas. Isso e perda de conteudo aprovado por um clique errado.
//
// Regra correta: noticia com variante nao e apagavel. O banco passa a recusar,
// em vez de destruir em silencio. Para tirar a noticia de circulacao existe
// status/relevancia, nao exclusao.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('variantes')
    const campo = col.fields.getByName('noticia')
    if (campo) {
      campo.cascadeDelete = false
      app.save(col)
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('variantes')
    const campo = col.fields.getByName('noticia')
    if (campo) {
      campo.cascadeDelete = true
      app.save(col)
    }
  },
)
