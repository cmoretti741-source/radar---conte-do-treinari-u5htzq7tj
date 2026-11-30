// Matriz provedor x ação: AQUI se declara o que cada provedor sabe fazer.
//
// Passou a fazer vídeo? Marca o checkbox. Não é migration, não é código.
//
// O campo testado é o que impede a configuração de mentir: uma combinação só
// pode virar padrão depois de uma geração de teste bem-sucedida (R-37 da spec).
migrate(
  (app) => {
    const acoesId = app.findCollectionByNameOrId('acoes_midia').id
    const provId = app.findCollectionByNameOrId('provedores').id

    const collection = new Collection({
      name: 'provedor_acao',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        {
          name: 'provedor',
          type: 'relation',
          required: true,
          collectionId: provId,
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
        { name: 'suporta', type: 'bool' },
        // Modelo interno do provedor (ex.: um modelo de imagem específico).
        // É detalhe do provedor, não decisão de negócio.
        { name: 'modelo_padrao', type: 'text' },
        // Ajustes dessa combinação (proporção, duração, formato).
        { name: 'config', type: 'json', maxSize: 50000 },
        // 'nao_testado' | 'ok' | 'falhou'. Só 'ok' pode virar padrão.
        {
          name: 'testado',
          type: 'select',
          maxSelect: 1,
          values: ['nao_testado', 'ok', 'falhou'],
        },
        { name: 'testado_em', type: 'date' },
        { name: 'teste_erro', type: 'text' },
        // Provedor que só aceita pessoa real como origem (regra da marca).
        { name: 'exige_pessoa_real', type: 'bool' },
        { name: 'observacao', type: 'text' },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_provedor_acao ON provedor_acao (provedor, acao)'],
    })
    app.save(collection)
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('provedor_acao'))
  },
)
