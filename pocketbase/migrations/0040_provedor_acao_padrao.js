// O mapa "onde gerar o quê": padrão por ação, por cliente.
//
// Por cliente porque o Radar é multi-cliente (R-41): um padrão global vazaria
// regra de um cliente para outro.
migrate(
  (app) => {
    const clienteId = app.findCollectionByNameOrId('clientes').id
    const acoesId = app.findCollectionByNameOrId('acoes_midia').id
    const provId = app.findCollectionByNameOrId('provedores').id

    const collection = new Collection({
      name: 'provedor_acao_padrao',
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
        {
          name: 'acao',
          type: 'relation',
          required: true,
          collectionId: acoesId,
          maxSelect: 1,
          cascadeDelete: true,
        },
        {
          name: 'provedor',
          type: 'relation',
          required: true,
          collectionId: provId,
          maxSelect: 1,
          cascadeDelete: true,
        },
        { name: 'ativo', type: 'bool' },
        { name: 'config', type: 'json', maxSize: 50000 },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_padrao_cliente_acao ON provedor_acao_padrao (cliente, acao)',
      ],
    })
    app.save(collection)
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('provedor_acao_padrao'))
  },
)
