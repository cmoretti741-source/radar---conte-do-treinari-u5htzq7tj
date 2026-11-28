migrate(
  (app) => {
    let cliente
    try {
      cliente = app.findFirstRecordByData('clientes', 'nome', 'Treinari')
    } catch (_) {
      return
    }

    // Canais: fase 1 ativos (ce.moretti), fase 2 desligados (Treinari).
    // status_implementacao = nao_disponivel ate a integracao de API ser autorizada.
    const canais = [
      {
        nome: 'ce.moretti - Instagram',
        tipo_rede: 'instagram',
        perfil_ref: 'ce.moretti',
        voz: 'eu',
        ativo: true,
      },
      {
        nome: 'ce.moretti - LinkedIn',
        tipo_rede: 'linkedin',
        perfil_ref: 'linkedin.com/in/cemoretti',
        voz: 'eu',
        ativo: true,
      },
      {
        nome: 'Treinari - Instagram',
        tipo_rede: 'instagram',
        perfil_ref: 'treinari',
        voz: 'nos',
        ativo: false,
      },
      {
        nome: 'Treinari - LinkedIn',
        tipo_rede: 'linkedin',
        perfil_ref: 'treinari',
        voz: 'nos',
        ativo: false,
      },
    ]

    const existentes = app.findRecordsByFilter('canais', "cliente = '" + cliente.id + "'", '', 0, 0)
    const jaTem = []
    for (let k = 0; k < existentes.length; k++) jaTem.push(existentes[k].getString('nome'))

    for (let i = 0; i < canais.length; i++) {
      const c = canais[i]
      if (jaTem.indexOf(c.nome) >= 0) continue

      const rec = new Record(app.findCollectionByNameOrId('canais'))
      rec.set('cliente', cliente.id)
      rec.set('nome', c.nome)
      rec.set('tipo_rede', c.tipo_rede)
      rec.set('perfil_ref', c.perfil_ref)
      rec.set('voz', c.voz)
      rec.set('ativo', c.ativo)
      rec.set('status_implementacao', 'nao_disponivel')
      app.save(rec)
    }
  },
  (app) => {
    // Canais sao dado de trabalho: reverter nao apaga.
  },
)
