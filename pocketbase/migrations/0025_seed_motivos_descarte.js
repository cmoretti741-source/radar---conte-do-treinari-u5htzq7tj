migrate(
  (app) => {
    // Motivos que estavam hardcoded no modal de descarte. Idempotente: pula o que ja existe.
    const motivos = [
      'Não é o nosso tom',
      'Fato errado ou desatualizado',
      'Já falamos disso recentemente',
      'Não interessa ao nosso público',
      'Sem relação com o que vendemos',
    ]

    const colecao = app.findCollectionByNameOrId('motivos_descarte')

    for (let i = 0; i < motivos.length; i++) {
      const nome = motivos[i]
      let existe = false
      try {
        app.findFirstRecordByData('motivos_descarte', 'nome', nome)
        existe = true
      } catch (_) {
        existe = false
      }
      if (existe) continue

      const rec = new Record(colecao)
      rec.set('nome', nome)
      app.save(rec)
    }
  },
  (app) => {
    // Dado de configuracao do usuario: reverter nao apaga.
  },
)
