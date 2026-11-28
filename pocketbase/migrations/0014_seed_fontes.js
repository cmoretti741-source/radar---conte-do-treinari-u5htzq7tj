migrate(
  (app) => {
    const clienteId = app.findCollectionByNameOrId('clientes').id

    let cliente
    try {
      cliente = app.findFirstRecordByData('clientes', 'nome', 'Treinari')
    } catch (_) {
      cliente = new Record(app.findCollectionByNameOrId('clientes'))
      cliente.set('nome', 'Treinari')
      cliente.set('tipo', 'proprio')
      cliente.set('status', 'ativo')
      cliente.set('publico', false)
      cliente.set('inicio', new Date().toISOString())
      cliente.set(
        'observacao',
        'Cliente base do sistema. Perfis: @ce.moretti (pessoal) e @treinari.',
      )
      app.save(cliente)
    }

    const fontes = [
      {
        nome: 'Portal Siderurgia Brasil',
        url: 'https://siderurgiabrasil.com.br/feed/',
        tipo: 'rss',
        escopo: 'setor',
        observacao:
          'Fonte principal do setor. Testada em 28/11/2026: 10 itens, atualizada no mesmo dia.',
      },
      {
        nome: 'Valor Economico',
        url: 'https://valor.globo.com/rss/valor/',
        tipo: 'rss',
        escopo: 'economia',
        observacao: '100 itens. Economia ampla: exige filtro por termo. Testada em 28/11/2026.',
      },
      {
        nome: 'InfoMoney',
        url: 'https://www.infomoney.com.br/feed/',
        tipo: 'rss',
        escopo: 'economia',
        observacao: '10 itens. Economia ampla: exige filtro por termo. Testada em 28/11/2026.',
      },
      {
        nome: 'Diario do Comercio',
        url: 'https://www.diariodocomercio.com.br/feed/',
        tipo: 'rss',
        escopo: 'economia',
        observacao: '10 itens. Negocios e economia. Testada em 28/11/2026.',
      },
    ]

    for (let i = 0; i < fontes.length; i++) {
      const f = fontes[i]
      let existe = null
      try {
        existe = app.findFirstRecordByData('fontes', 'url', f.url)
      } catch (_) {
        existe = null
      }
      if (existe) continue

      const rec = new Record(app.findCollectionByNameOrId('fontes'))
      rec.set('cliente', cliente.id)
      rec.set('nome', f.nome)
      rec.set('url', f.url)
      rec.set('tipo', f.tipo)
      rec.set('escopo', f.escopo)
      rec.set('ativo', true)
      rec.set('leituras_em_erro', 0)
      rec.set('observacao', f.observacao)
      app.save(rec)
    }
  },
  (app) => {
    // Reverter o seed nao apaga as fontes: elas sao dado de trabalho do cliente.
  },
)
