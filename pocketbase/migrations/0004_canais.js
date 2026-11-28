migrate(
  (app) => {
    const clienteId = app.findCollectionByNameOrId('clientes').id

    const collection = new Collection({
      name: 'canais',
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
        {
          name: 'tipo_rede',
          type: 'select',
          required: true,
          values: ['instagram', 'linkedin', 'facebook', 'youtube'],
          maxSelect: 1,
        },
        { name: 'perfil_ref', type: 'text' },
        {
          name: 'voz',
          type: 'select',
          required: true,
          values: ['eu', 'nos'],
          maxSelect: 1,
        },
        { name: 'ativo', type: 'bool' },
        {
          name: 'status_implementacao',
          type: 'select',
          required: true,
          values: ['pronto', 'nao_disponivel'],
          maxSelect: 1,
        },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_canais_cliente_nome ON canais (cliente, nome)'],
    })
    app.save(collection)
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('canais'))
  },
)
