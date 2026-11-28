migrate(
  (app) => {
    const publicacaoId = app.findCollectionByNameOrId('publicacoes').id

    const collection = new Collection({
      name: 'metricas',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        {
          name: 'publicacao',
          type: 'relation',
          required: true,
          collectionId: publicacaoId,
          maxSelect: 1,
          cascadeDelete: true,
        },
        { name: 'data_leitura', type: 'date', required: true },
        { name: 'alcance', type: 'number', onlyInt: true },
        { name: 'visualizacoes', type: 'number', onlyInt: true },
        { name: 'curtidas', type: 'number', onlyInt: true },
        { name: 'comentarios', type: 'number', onlyInt: true },
        { name: 'salvamentos', type: 'number', onlyInt: true },
        { name: 'compartilhamentos', type: 'number', onlyInt: true },
        { name: 'cliques_link', type: 'number', onlyInt: true },
        { name: 'seguidores_ganhos', type: 'number', onlyInt: true },
        {
          name: 'disponibilidade',
          type: 'select',
          values: ['completa', 'parcial', 'indisponivel'],
          maxSelect: 1,
        },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_metricas_pub_data ON metricas (publicacao, data_leitura)'],
    })
    app.save(collection)
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('metricas'))
  },
)
