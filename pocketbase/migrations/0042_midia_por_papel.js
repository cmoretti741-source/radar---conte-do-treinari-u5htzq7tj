// Campos novos no tipo de criativo e na variante.
//
// tipos_criativo:
//   midia_por_papel  -> {papel: chave_da_acao | ""} — é AQUI que o formato do
//                       Reel é escolhido na tela. Papel vazio = tipográfico,
//                       e tipográfico não é pendência.
//   motor_por_acao   -> {acao: provedor_id} — exceção do tipo ao padrão global.
//   montagem         -> como as peças viram a peça final.
//
// variantes:
//   geracao        -> de qual lote de geração veio
//   drive_pasta    -> caminho no Drive
//   drive_arquivos -> lista dos arquivos gravados
//   gerado_em      -> quando foi gravado (estado final da spec)
migrate(
  (app) => {
    const tipos = app.findCollectionByNameOrId('tipos_criativo')
    tipos.fields.add(new JSONField({ name: 'midia_por_papel', maxSize: 50000 }))
    tipos.fields.add(new JSONField({ name: 'motor_por_acao', maxSize: 50000 }))
    tipos.fields.add(new TextField({ name: 'montagem', max: 20000 }))
    app.save(tipos)

    const variantes = app.findCollectionByNameOrId('variantes')
    const geracoesId = app.findCollectionByNameOrId('geracoes').id
    variantes.fields.add(
      new RelationField({
        name: 'geracao',
        collectionId: geracoesId,
        maxSelect: 1,
        cascadeDelete: false,
      }),
    )
    variantes.fields.add(new TextField({ name: 'drive_pasta' }))
    variantes.fields.add(new JSONField({ name: 'drive_arquivos', maxSize: 100000 }))
    variantes.fields.add(new DateField({ name: 'gerado_em' }))
    app.save(variantes)
  },
  (app) => {
    const tipos = app.findCollectionByNameOrId('tipos_criativo')
    tipos.fields.removeByName('midia_por_papel')
    tipos.fields.removeByName('motor_por_acao')
    tipos.fields.removeByName('montagem')
    app.save(tipos)

    const variantes = app.findCollectionByNameOrId('variantes')
    variantes.fields.removeByName('geracao')
    variantes.fields.removeByName('drive_pasta')
    variantes.fields.removeByName('drive_arquivos')
    variantes.fields.removeByName('gerado_em')
    app.save(variantes)
  },
)
