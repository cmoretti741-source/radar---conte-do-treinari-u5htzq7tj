// Base visual da marca: sem isso o sistema inventa um estilo, e o Carlos acaba
// com carrosseis no estilo que o agente imaginou, nao no dele.
migrate(
  (app) => {
    const marcas = app.findCollectionByNameOrId('marcas')

    // O que aparece na maioria dos slides.
    marcas.fields.add(
      new SelectField({
        name: 'visual_cena',
        maxSelect: 1,
        values: ['fabrica_real', 'pessoa_real', 'tipografico', 'misto'],
      }),
    )

    // Tratamento da imagem.
    marcas.fields.add(
      new SelectField({
        name: 'visual_estilo',
        maxSelect: 1,
        values: ['foto_real', 'foto_tratada_escura', 'ilustracao_limpa'],
      }),
    )

    // Proporcao do carrossel.
    marcas.fields.add(
      new SelectField({
        name: 'visual_proporcao',
        maxSelect: 1,
        values: ['4:5', '1:1', '9:16'],
      }),
    )

    // Cores em texto livre: "#1a1a1a, #c8a165".
    marcas.fields.add(new TextField({ name: 'visual_cores' }))

    // Autorizacao registrada para citar cliente pelo nome.
    marcas.fields.add(new TextField({ name: 'clientes_autorizados' }))

    app.save(marcas)
  },
  (app) => {
    const marcas = app.findCollectionByNameOrId('marcas')
    marcas.fields.removeByName('visual_cena')
    marcas.fields.removeByName('visual_estilo')
    marcas.fields.removeByName('visual_proporcao')
    marcas.fields.removeByName('visual_cores')
    marcas.fields.removeByName('clientes_autorizados')
    app.save(marcas)
  },
)
