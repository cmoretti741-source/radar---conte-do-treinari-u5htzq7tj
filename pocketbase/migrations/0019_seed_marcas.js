migrate(
  (app) => {
    let cliente
    try {
      cliente = app.findFirstRecordByData('clientes', 'nome', 'Treinari')
    } catch (_) {
      return
    }

    const perfis = [
      {
        perfil: 'ce.moretti',
        voz: 'eu',
        posicionamento:
          'Consultor que reduz o custo operacional de industrias, medindo antes e depois.',
        tom: 'Direto, com numero na frente. Fala como quem esteve na fabrica. Admite erro e mostra o que aprendeu. Nunca usa jargao de consultoria.',
        pilares:
          'Prova (resultado medido), objecao (o medo de que reducao de custo seja corte de gente), autoridade (metodo e diagnostico).',
        o_que_nao_dizer:
          'Nao citar nome de cliente sem autorizacao. Nao prometer percentual de resultado antes de medir. Nao falar mal de concorrente. Nao usar tom de venda direta. Nao dar dado de cliente identificavel.',
        publico:
          'Dono e diretor de industria metalurgica de pequeno e medio porte, que ja tentou cortar custo e viu voltar.',
        provas:
          'Projetos de reducao de custo com resultado medido antes e depois. A preencher com os numeros reais autorizados.',
      },
      {
        perfil: 'treinari',
        voz: 'nos',
        posicionamento:
          'Consultoria que reduz custo operacional de industrias com metodo, sustentando o ganho depois do projeto.',
        tom: 'Institucional, tecnico e claro. Fala em resultado de cliente, nao em opiniao pessoal. Evita adjetivo sem numero.',
        pilares:
          'Prova (caso e indicador), objecao (custo do projeto versus retorno), autoridade (metodo Lean como sustentacao do ganho).',
        o_que_nao_dizer:
          'Nao usar nome de cliente sem autorizacao registrada. Nao prometer prazo ou percentual nao contratado. Nao comparar com concorrente pelo nome. Nao publicar dado sensivel de cliente.',
        publico:
          'Industria de pequeno e medio porte com custo operacional crescente e dificuldade de sustentar ganho depois do projeto.',
        provas:
          'Casos de cliente com indicador antes e depois. A preencher quando houver autorizacao registrada para citar.',
      },
    ]

    const existentes = app.findRecordsByFilter('marcas', "cliente = '" + cliente.id + "'", '', 0, 0)
    const jaTem = []
    for (let k = 0; k < existentes.length; k++) jaTem.push(existentes[k].getString('perfil'))

    for (let i = 0; i < perfis.length; i++) {
      const p = perfis[i]
      if (jaTem.indexOf(p.perfil) >= 0) continue

      const rec = new Record(app.findCollectionByNameOrId('marcas'))
      rec.set('cliente', cliente.id)
      rec.set('perfil', p.perfil)
      rec.set('voz', p.voz)
      rec.set('posicionamento', p.posicionamento)
      rec.set('tom', p.tom)
      rec.set('pilares', p.pilares)
      rec.set('o_que_nao_dizer', p.o_que_nao_dizer)
      rec.set('publico', p.publico)
      rec.set('provas', p.provas)
      app.save(rec)
    }
  },
  (app) => {
    // Base de marca e dado editavel do cliente: reverter nao apaga.
  },
)
