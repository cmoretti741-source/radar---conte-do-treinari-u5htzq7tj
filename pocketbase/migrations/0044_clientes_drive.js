// Pasta raiz do Drive, por cliente.
//
// O Drive é o destino final desta fase e a fronteira com a spec de publicação:
// ela lê o manifest de lá e não precisa saber gerar mídia.
//
// Guardado no cliente porque o Radar é multi-cliente (R-41) e cada cliente pode
// ter a sua pasta.
migrate(
  (app) => {
    const clientes = app.findCollectionByNameOrId('clientes')
    clientes.fields.add(new TextField({ name: 'drive_pasta_raiz', max: 500 }))
    clientes.fields.add(new TextField({ name: 'drive_folder_id' }))
    app.save(clientes)
  },
  (app) => {
    const clientes = app.findCollectionByNameOrId('clientes')
    clientes.fields.removeByName('drive_pasta_raiz')
    clientes.fields.removeByName('drive_folder_id')
    app.save(clientes)
  },
)
