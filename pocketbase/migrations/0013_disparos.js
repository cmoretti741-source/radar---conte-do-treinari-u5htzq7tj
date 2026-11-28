migrate(
  (app) => {
    const clienteId = app.findCollectionByNameOrId('clientes').id

    const collection = new Collection({
      name: 'disparos',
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
        { name: 'executado_em', type: 'date', required: true },
        { name: 'variantes_geradas', type: 'number', onlyInt: true },
        { name: 'noticias_novas', type: 'number', onlyInt: true },
        {
          name: 'resultado',
          type: 'select',
          values: ['ok', 'parcial', 'erro'],
          maxSelect: 1,
        },
        { name: 'mensagem', type: 'text' },
      ],
      indexes: ['CREATE INDEX idx_disparos_cliente ON disparos (cliente, executado_em DESC)'],
    })
    app.save(collection)
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('disparos'))
  },
)
