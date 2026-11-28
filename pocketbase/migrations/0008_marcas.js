migrate(
  (app) => {
    const clienteId = app.findCollectionByNameOrId('clientes').id

    const collection = new Collection({
      name: 'marcas',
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
        { name: 'perfil', type: 'text', required: true },
        { name: 'voz', type: 'select', required: true, values: ['eu', 'nos'], maxSelect: 1 },
        { name: 'posicionamento', type: 'text' },
        { name: 'tom', type: 'text' },
        { name: 'pilares', type: 'text' },
        { name: 'o_que_nao_dizer', type: 'text' },
        { name: 'publico', type: 'text' },
        { name: 'provas', type: 'text' },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_marcas_cliente_perfil ON marcas (cliente, perfil)'],
    })
    app.save(collection)
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('marcas'))
  },
)
