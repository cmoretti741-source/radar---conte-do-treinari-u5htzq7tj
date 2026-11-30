// Ação de mídia: o VOCABULÁRIO do sistema.
//
// O sistema não conhece provedor nenhum. Ele conhece "imagem de cena",
// "narração", "vídeo de pessoa". Quem executa cada ação é dado de outra
// coleção (provedor_acao), não constante no código.
//
// A própria lista de ações é dado: uma ação que não existe hoje pode ser
// criada amanhã sem renomear nada no código.
migrate(
  (app) => {
    const collection = new Collection({
      name: 'acoes_midia',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'nome', type: 'text', required: true },
        // Chave estável, usada no código e nos briefings. Separada do nome
        // porque o nome é o que o dono lê e pode ser reescrito.
        { name: 'chave', type: 'text', required: true },
        {
          name: 'tipo_saida',
          type: 'select',
          maxSelect: 1,
          values: ['imagem', 'video', 'audio', 'texto'],
        },
        { name: 'descricao', type: 'text' },
        { name: 'ativo', type: 'bool' },
        { name: 'ordem', type: 'number' },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_acoes_chave ON acoes_midia (chave)'],
    })
    app.save(collection)
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('acoes_midia'))
  },
)
