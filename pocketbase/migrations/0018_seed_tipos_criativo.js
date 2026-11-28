migrate(
  (app) => {
    let cliente
    try {
      cliente = app.findFirstRecordByData('clientes', 'nome', 'Treinari')
    } catch (_) {
      return
    }

    // Tipos de criativo: campo e lista agora, geracao de midia em versao futura.
    const tipos = [
      { nome: 'texto', ativo: true, gera_midia: false, disponivel_na_versao: true },
      { nome: 'carrossel', ativo: true, gera_midia: false, disponivel_na_versao: true },
      { nome: 'estatico', ativo: true, gera_midia: false, disponivel_na_versao: true },
      { nome: 'reel', ativo: true, gera_midia: true, disponivel_na_versao: false },
      { nome: 'filme 3s + carrossel', ativo: false, gera_midia: true, disponivel_na_versao: false },
      { nome: 'outdoor com voz', ativo: false, gera_midia: true, disponivel_na_versao: false },
    ]

    const existentes = app.findRecordsByFilter(
      'tipos_criativo',
      "cliente = '" + cliente.id + "'",
      '',
      0,
      0,
    )
    const jaTem = []
    for (let k = 0; k < existentes.length; k++) jaTem.push(existentes[k].getString('nome'))

    for (let i = 0; i < tipos.length; i++) {
      const t = tipos[i]
      if (jaTem.indexOf(t.nome) >= 0) continue

      const rec = new Record(app.findCollectionByNameOrId('tipos_criativo'))
      rec.set('cliente', cliente.id)
      rec.set('nome', t.nome)
      rec.set('ativo', t.ativo)
      rec.set('gera_midia', t.gera_midia)
      rec.set('disponivel_na_versao', t.disponivel_na_versao)
      app.save(rec)
    }
  },
  (app) => {
    // Tipos sao dado de configuracao: reverter nao apaga.
  },
)
