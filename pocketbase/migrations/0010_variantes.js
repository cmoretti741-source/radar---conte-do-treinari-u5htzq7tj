migrate(
  (app) => {
    const noticiaId = app.findCollectionByNameOrId('noticias').id
    const canalId = app.findCollectionByNameOrId('canais').id

    const collection = new Collection({
      name: 'variantes',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        {
          name: 'noticia',
          type: 'relation',
          required: true,
          collectionId: noticiaId,
          maxSelect: 1,
          cascadeDelete: true,
        },
        {
          name: 'canal',
          type: 'relation',
          required: true,
          collectionId: canalId,
          maxSelect: 1,
          cascadeDelete: false,
        },
        { name: 'voz', type: 'select', required: true, values: ['eu', 'nos'], maxSelect: 1 },
        {
          name: 'angulo',
          type: 'select',
          required: true,
          values: ['opiniao', 'prova', 'objecao', 'autoridade'],
          maxSelect: 1,
        },
        {
          name: 'publico',
          type: 'select',
          required: true,
          values: ['dono_industria', 'gestor_operacoes', 'par_consultor'],
          maxSelect: 1,
        },
        { name: 'objecao', type: 'text', required: true },
        { name: 'gancho', type: 'text', required: true },
        { name: 'texto', type: 'text', required: true },
        { name: 'hashtags', type: 'text' },
        {
          name: 'formato',
          type: 'select',
          required: true,
          values: ['reel', 'carrossel', 'estatico', 'artigo'],
          maxSelect: 1,
        },
        {
          name: 'tipo_criativo',
          type: 'relation',
          collectionId: app.findCollectionByNameOrId('tipos_criativo').id,
          maxSelect: 1,
          cascadeDelete: false,
        },
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['rascunho', 'aprovado', 'publicado', 'descartado'],
          maxSelect: 1,
        },
        { name: 'aprovado_em', type: 'date' },
        { name: 'motivo_descarte', type: 'text' },
        {
          name: 'criticidade',
          type: 'select',
          values: ['banal', 'leve', 'grave', 'gravissimo'],
          maxSelect: 1,
        },
        { name: 'texto_gerado_original', type: 'text' },
        { name: 'disparo_id', type: 'text' },
      ],
      indexes: [
        'CREATE INDEX idx_variantes_noticia ON variantes (noticia)',
        'CREATE INDEX idx_variantes_status ON variantes (status)',
      ],
    })
    app.save(collection)
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('variantes'))
  },
)
