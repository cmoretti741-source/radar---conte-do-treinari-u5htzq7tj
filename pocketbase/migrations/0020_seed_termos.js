migrate(
  (app) => {
    let cliente
    try {
      cliente = app.findFirstRecordByData('clientes', 'nome', 'Treinari')
    } catch (_) {
      return
    }

    const termos = [
      {
        nome: 'piso do frete rodoviario',
        prioridade: 1,
        observacao: 'Afeta custo de insumo e de entrega. Rende pauta de objecao.',
      },
      {
        nome: 'preco do aco plano',
        prioridade: 2,
        observacao: 'Insumo direto do cliente industrial. Rende prova e autoridade.',
      },
      {
        nome: 'importacao de aco chines',
        prioridade: 3,
        observacao: 'Defesa comercial e concorrencia. Rende autoridade.',
      },
    ]

    const existentes = app.findRecordsByFilter('termos', "cliente = '" + cliente.id + "'", '', 0, 0)
    const jaTem = []
    for (let k = 0; k < existentes.length; k++) jaTem.push(existentes[k].getString('nome'))

    for (let i = 0; i < termos.length; i++) {
      const t = termos[i]
      if (jaTem.indexOf(t.nome) >= 0) continue

      const rec = new Record(app.findCollectionByNameOrId('termos'))
      rec.set('cliente', cliente.id)
      rec.set('nome', t.nome)
      rec.set('ativo', true)
      rec.set('prioridade', t.prioridade)
      rec.set('observacao', t.observacao)
      app.save(rec)
    }
  },
  (app) => {
    // Termos sao dado do cliente: reverter nao apaga.
  },
)
