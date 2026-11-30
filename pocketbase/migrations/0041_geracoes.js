// Lote de geração: uma rodada de "Gerar selecionados".
//
// Fica separado da variante porque o lote tem vida própria: começa, avança
// item por item e pode falhar no meio. Sem ele, não há como retomar nem saber
// o que já saiu naquela rodada.
migrate(
  (app) => {
    const clienteId = app.findCollectionByNameOrId('clientes').id

    const collection = new Collection({
      name: 'geracoes',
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
        { name: 'responsavel', type: 'text' },
        {
          name: 'status',
          type: 'select',
          maxSelect: 1,
          values: ['rascunho', 'em_andamento', 'concluida', 'parcial', 'falhou'],
        },
        // Lista dos ids de variante selecionados neste lote.
        { name: 'itens', type: 'json', maxSize: 200000 },
        // Caminho da pasta gravada no Drive.
        { name: 'pasta_drive', type: 'text' },
        { name: 'drive_folder_id', type: 'text' },
        // O manifest exato que foi para o Drive: é o contrato com a spec de
        // publicação.
        { name: 'manifest', type: 'json', maxSize: 200000 },
        { name: 'total', type: 'number' },
        { name: 'concluidos', type: 'number' },
        { name: 'falhas', type: 'number' },
        { name: 'observacao', type: 'text' },
      ],
    })
    app.save(collection)
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('geracoes'))
  },
)
