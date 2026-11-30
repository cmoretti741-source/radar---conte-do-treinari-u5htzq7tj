// Provedor de mídia. Nenhum nome de app existe no código: isto é cadastro.
//
// nivel:
//  1 = provedor com adaptador já escrito; cadastrar é nome + chave
//  2 = provedor chamado por HTTP genérico; cadastrar é preencher o formulário
//  3 = provedor que exige integração específica (upload em etapas, webhook,
//      assinatura própria). Cadastrar não basta: precisa de adaptador. A tela
//      diz isso em vez de aceitar a escolha e falhar depois.
migrate(
  (app) => {
    const collection = new Collection({
      name: 'provedores',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'nome', type: 'text', required: true },
        { name: 'ativo', type: 'bool' },
        {
          name: 'nivel',
          type: 'select',
          maxSelect: 1,
          values: ['1', '2', '3'],
        },
        // Nome do segredo no Skip (ex.: CHAVE_PROVEDOR_X). NUNCA o valor:
        // segredo que circula vira incidente.
        { name: 'chave_ref', type: 'text' },
        // Configuração própria do provedor. No nível 2 guarda o formulário
        // HTTP (url, metodo, headers, corpo com marcadores, caminho do
        // resultado). No nível 1/3, ajustes específicos do adaptador.
        { name: 'config', type: 'json', maxSize: 200000 },
        { name: 'observacao', type: 'text' },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_provedores_nome ON provedores (nome)'],
    })
    app.save(collection)
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('provedores'))
  },
)
