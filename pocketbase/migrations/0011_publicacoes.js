migrate(
  (app) => {
    const varianteId = app.findCollectionByNameOrId('variantes').id

    const collection = new Collection({
      name: 'publicacoes',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        {
          name: 'variante',
          type: 'relation',
          required: true,
          collectionId: varianteId,
          maxSelect: 1,
          cascadeDelete: true,
        },
        {
          name: 'canal',
          type: 'relation',
          required: true,
          collectionId: app.findCollectionByNameOrId('canais').id,
          maxSelect: 1,
          cascadeDelete: false,
        },
        { name: 'publicado_em', type: 'date', required: true },
        { name: 'id_externo', type: 'text' },
        { name: 'url_post', type: 'url' },
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['ok', 'falhou', 'indeterminado', 'na_fila'],
          maxSelect: 1,
        },
        { name: 'erro', type: 'text' },
      ],
      indexes: ['CREATE INDEX idx_publicacoes_variante ON publicacoes (variante)'],
    })
    app.save(collection)
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('publicacoes'))
  },
)
