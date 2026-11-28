migrate(
  (app) => {
    const clienteId = app.findCollectionByNameOrId('clientes').id

    const collection = new Collection({
      name: 'fontes',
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
        { name: 'nome', type: 'text', required: true },
        { name: 'url', type: 'url', required: true },
        {
          name: 'tipo',
          type: 'select',
          required: true,
          values: ['rss', 'pagina'],
          maxSelect: 1,
        },
        {
          name: 'escopo',
          type: 'select',
          required: true,
          values: ['setor', 'economia', 'geral'],
          maxSelect: 1,
        },
        { name: 'ativo', type: 'bool' },
        { name: 'ultima_leitura', type: 'date' },
        {
          name: 'ultimo_status',
          type: 'select',
          values: ['ok', 'erro'],
          maxSelect: 1,
        },
        { name: 'leituras_em_erro', type: 'number', onlyInt: true },
        { name: 'observacao', type: 'text' },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_fontes_cliente_url ON fontes (cliente, url)'],
    })
    app.save(collection)
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('fontes'))
  },
)
