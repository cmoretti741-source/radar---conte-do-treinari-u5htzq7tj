migrate(
  (app) => {
    let cliente
    try {
      cliente = app.findFirstRecordByData('clientes', 'nome', 'Treinari')
    } catch (_) {
      return
    }

    // Cadencia combinada em 13/11 com o agente de conteudo.
    // 12 posts/mes: 2a carrossel (prova), 4a reel (autoridade), 6a estatico (objecao).
    const dias = [
      { dia_semana: 'segunda', formato: 'carrossel', pilar: 'prova', horario: '18:00' },
      { dia_semana: 'quarta', formato: 'reel', pilar: 'autoridade', horario: '18:00' },
      { dia_semana: 'sexta', formato: 'estatico', pilar: 'objecao', horario: '18:00' },
    ]

    const existentes = app.findRecordsByFilter(
      'calendario_publicacao',
      "cliente = '" + cliente.id + "'",
      '',
      0,
      0,
    )
    const jaTem = []
    for (let k = 0; k < existentes.length; k++) jaTem.push(existentes[k].getString('dia_semana'))

    for (let i = 0; i < dias.length; i++) {
      const d = dias[i]
      if (jaTem.indexOf(d.dia_semana) >= 0) continue

      const rec = new Record(app.findCollectionByNameOrId('calendario_publicacao'))
      rec.set('cliente', cliente.id)
      rec.set('dia_semana', d.dia_semana)
      rec.set('formato', d.formato)
      rec.set('pilar', d.pilar)
      rec.set('horario', d.horario)
      rec.set('ativo', true)
      rec.set('vigencia_inicio', new Date().toISOString())
      app.save(rec)
    }
  },
  (app) => {
    // Calendario e dado do cliente: reverter nao apaga.
  },
)
