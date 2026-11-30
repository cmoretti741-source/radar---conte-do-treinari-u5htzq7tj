// Dia com mais de um post: o calendário pode ter N linhas ativas no mesmo dia
// (ex.: terça com carrossel/objeção às 8:30 e artigo/autoridade às 18:00).
//
// Até 30/11 o motor pegava a PRIMEIRA linha e ignorava as outras. Agora ele
// gera um conjunto de variantes por linha, e a variante guarda de qual linha
// veio — sem isso a etapa de publicação não saberia o horário de cada post.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('variantes')

    let temRelacao = false
    let temHorario = false
    const campos = col.fields || []
    for (let i = 0; i < campos.length; i++) {
      if (campos[i].name === 'calendario') temRelacao = true
      if (campos[i].name === 'horario_previsto') temHorario = true
    }

    if (!temRelacao) {
      col.fields.add(
        new RelationField({
          name: 'calendario',
          collectionId: app.findCollectionByNameOrId('calendario_publicacao').id,
          maxSelect: 1,
          required: false,
          cascadeDelete: false,
        }),
      )
    }
    if (!temHorario) {
      col.fields.add(new TextField({ name: 'horario_previsto', max: 20 }))
    }
    app.save(col)
  },
  (app) => {
    // Reverter não apaga o vínculo já gravado nas variantes.
  },
)
