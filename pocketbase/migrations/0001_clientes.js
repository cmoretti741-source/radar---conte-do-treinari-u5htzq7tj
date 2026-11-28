migrate(
  (app) => {
    const collection = new Collection({
      name: 'clientes',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'nome', type: 'text', required: true },
        {
          name: 'tipo',
          type: 'select',
          required: true,
          values: ['proprio', 'cliente'],
          maxSelect: 1,
        },
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['ativo', 'pausado', 'encerrado'],
          maxSelect: 1,
        },
        { name: 'inicio', type: 'date' },
        { name: 'fim', type: 'date' },
        { name: 'publico', type: 'bool' },
        { name: 'observacao', type: 'text' },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_clientes_nome ON clientes (nome)'],
    })
    app.save(collection)
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('clientes'))
  },
)
