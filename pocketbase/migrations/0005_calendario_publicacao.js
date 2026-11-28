migrate(
  (app) => {
    const clienteId = app.findCollectionByNameOrId('clientes').id

    const collection = new Collection({
      name: 'calendario_publicacao',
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
          name: 'dia_semana',
          type: 'select',
          required: true,
          values: ['segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado', 'domingo'],
          maxSelect: 1,
        },
        {
          name: 'formato',
          type: 'select',
          required: true,
          values: ['reel', 'carrossel', 'estatico', 'artigo'],
          maxSelect: 1,
        },
        {
          name: 'pilar',
          type: 'select',
          required: true,
          values: ['prova', 'objecao', 'autoridade'],
          maxSelect: 1,
        },
        { name: 'horario', type: 'text', required: true },
        { name: 'ativo', type: 'bool' },
        { name: 'vigencia_inicio', type: 'date' },
        { name: 'vigencia_fim', type: 'date' },
      ],
      indexes: [
        'CREATE INDEX idx_calendario_cliente_dia ON calendario_publicacao (cliente, dia_semana)',
      ],
    })
    app.save(collection)
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('calendario_publicacao'))
  },
)
