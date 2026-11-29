// Devolve os campos de sistema `created` e `updated` as colecoes que nasceram
// sem eles.
//
// Causa: as primeiras colecoes foram criadas com `new Collection({ fields: [...] })`
// informando a lista COMPLETA de campos. Ao fazer isso, os campos de sistema
// `created` e `updated` NAO entram sozinhos — so `id` e que vem sempre. O
// resultado: ordenar por `created` devolve 400 "invalid sort field".
//
// Isso nao e cosmetico: quando dois registros nascem no mesmo segundo, a tela
// nao consegue ordenar por data de criacao e a lista sai na ordem que o banco
// quiser. "O ultimo disparo" pode virar "um disparo qualquer".
//
// `motivos_descarte` (0024) e `users` ja tinham os campos. As demais, nao.
migrate(
  (app) => {
    const alvos = [
      'clientes',
      'termos',
      'fontes',
      'canais',
      'calendario_publicacao',
      'tipos_criativo',
      'regras_engajamento',
      'marcas',
      'noticias',
      'variantes',
      'publicacoes',
      'metricas',
      'disparos',
    ]

    for (let i = 0; i < alvos.length; i++) {
      let col
      try {
        col = app.findCollectionByNameOrId(alvos[i])
      } catch (_) {
        continue
      }
      let mexeu = false

      if (!col.fields.getByName('created')) {
        col.fields.add(new AutodateField({ name: 'created', onCreate: true, onUpdate: false }))
        mexeu = true
      }
      if (!col.fields.getByName('updated')) {
        col.fields.add(new AutodateField({ name: 'updated', onCreate: true, onUpdate: true }))
        mexeu = true
      }
      if (mexeu) app.save(col)
    }
  },
  (app) => {
    // Reverter removeria os campos e os dados de data: nao ha caminho seguro.
  },
)
