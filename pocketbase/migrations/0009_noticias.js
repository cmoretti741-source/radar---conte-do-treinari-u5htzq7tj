migrate(
  (app) => {
    const clienteId = app.findCollectionByNameOrId('clientes').id
    const termoId = app.findCollectionByNameOrId('termos').id

    const collection = new Collection({
      name: 'noticias',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        {
          name: 'cliente',
          type: 'relation',
          required: true,
          collectionId: clienteId,
          maxSelect: 1,
          cascadeDelete: true,
        },
        { name: 'titulo', type: 'text', required: true },
        { name: 'fonte', type: 'text', required: true },
        { name: 'url', type: 'url', required: true },
        { name: 'data_publicacao', type: 'date', required: true },
        { name: 'resumo', type: 'text' },
        {
          name: 'termo',
          type: 'relation',
          collectionId: termoId,
          maxSelect: 1,
          cascadeDelete: false,
        },
        {
          name: 'relevancia',
          type: 'select',
          required: true,
          values: ['alta', 'media', 'baixa'],
          maxSelect: 1,
        },
        { name: 'virou_conteudo', type: 'bool' },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_noticias_cliente_url ON noticias (cliente, url)',
        'CREATE INDEX idx_noticias_data ON noticias (data_publicacao DESC)',
      ],
    })
    app.save(collection)
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('noticias'))
  },
)
