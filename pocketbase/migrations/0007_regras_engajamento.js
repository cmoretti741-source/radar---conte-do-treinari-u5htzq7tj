migrate(
  (app) => {
    const collection = new Collection({
      name: 'regras_engajamento',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        {
          name: 'tipo_rede',
          type: 'select',
          required: true,
          values: ['instagram', 'linkedin', 'facebook', 'youtube'],
          maxSelect: 1,
        },
        { name: 'limite_caracteres', type: 'number', onlyInt: true, required: true },
        { name: 'gancho_ate', type: 'number', onlyInt: true },
        { name: 'max_hashtags', type: 'number', onlyInt: true },
        { name: 'cta_obrigatorio', type: 'bool' },
        { name: 'formatos_permitidos', type: 'text' },
        { name: 'melhor_horario', type: 'text' },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_regras_rede ON regras_engajamento (tipo_rede)'],
    })
    app.save(collection)
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('regras_engajamento'))
  },
)
