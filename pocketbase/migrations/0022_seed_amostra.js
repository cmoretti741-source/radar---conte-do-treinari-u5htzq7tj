migrate(
  (app) => {
    let cliente
    try {
      cliente = app.findFirstRecordByData('clientes', 'nome', 'Treinari')
    } catch (_) {
      return
    }

    let jaTem = 0
    try {
      jaTem = app.findRecordsByFilter('noticias', "cliente = '" + cliente.id + "'", '', 1, 0).length
    } catch (_) {
      jaTem = 0
    }
    if (jaTem > 0) return

    function idDoTermo(nome) {
      try {
        return app.findFirstRecordByData('termos', 'nome', nome).id
      } catch (_) {
        return ''
      }
    }
    function idDoCanal(nome) {
      try {
        return app.findFirstRecordByData('canais', 'nome', nome).id
      } catch (_) {
        return ''
      }
    }

    const termoAcoPlano = idDoTermo('preco do aco plano')
    const termoImportacao = idDoTermo('importacao de aco chines')

    const canalIG = idDoCanal('ce.moretti - Instagram')
    const canalLI = idDoCanal('ce.moretti - LinkedIn')

    const noticias = [
      {
        titulo: 'Aço importado amplia pressão sobre a indústria',
        fonte: 'Portal Siderurgia Brasil',
        url: 'https://siderurgiabrasil.com.br/2026/11/28/aco-importado-amplia-pressao-sobre-a-industria-2/',
        data_publicacao: '2026-11-28 13:35:58.000Z',
        resumo:
          'Produção brasileira de aço caiu 2,3% até outubro de 2026 e o consumo aparente recuou 3,4%. Mesmo com menos importação, o aço estrangeiro segue pressionando o setor.',
        termo: termoImportacao,
        relevancia: 'alta',
        variantes: [
          {
            canal: canalIG,
            voz: 'eu',
            angulo: 'objecao',
            publico: 'dono_industria',
            objecao: 'reduzir custo e so cortar gente',
            formato: 'carrossel',
            hashtags: '#custop industrial #siderurgia #gestao industrial',
            gancho:
              'Sua metalúrgica está perdendo margem para o aço que vem de fora. E o corte de custo que você fez no ano passado não resolve isso.',
            texto:
              'Sua metalúrgica está perdendo margem para o aço que vem de fora.\n\nE o corte de custo que você fez no ano passado não resolve isso, porque o problema não estava no seu chão de fábrica.\n\nO número: a produção brasileira de aço caiu 2,3% até outubro, e o consumo aparente recuou 3,4%. Menos importação entrando, mas o aço estrangeiro continuou pressionando o preço.\n\nTraduzindo para quem toca a fábrica: o seu custo unitário subiu enquanto o preço que o mercado aceita pagar caiu. Apertar mais o time não fecha essa conta.\n\nO que fecha é medir onde o custo realmente se forma: refugo, setup, hora parada, retrabalho. Na maioria das fábricas que eu entro, 20% a 30% do custo operacional está em coisa que ninguém mede porque nunca foi medido.\n\nE aqui está a parte que quase ninguém quer ouvir: cortar gente é o caminho mais caro. Você perde conhecimento, perde capacidade, e em seis meses o custo volta com juros.\n\nAntes de decidir qualquer corte, meça. Se você não sabe o seu custo por peça hoje, qualquer decisão é chute com planilha em cima.',
          },
          {
            canal: canalLI,
            voz: 'eu',
            angulo: 'autoridade',
            publico: 'gestor_operacoes',
            objecao: 'nao tenho tempo para medir, preciso decidir agora',
            formato: 'artigo',
            hashtags: '#custos #industria #lean',
            gancho:
              'A produção de aço no Brasil caiu 2,3% até outubro e o consumo aparente recuou 3,4%. O setor está em compressão de margem, não de volume.',
            texto:
              'A produção de aço no Brasil caiu 2,3% até outubro e o consumo aparente recuou 3,4%. O setor está em compressão de margem, não de volume.\n\nQuando li o dado, a pergunta que me veio não foi sobre preço. Foi sobre estrutura de custo.\n\nPorque existe uma diferença entre as duas coisas, e ela decide quem sobrevive ao ciclo:\n\nEmpresa que compete por preço precisa ter o menor custo da categoria. Empresa que compete por entrega e confiabilidade pode cobrar mais, desde que saiba provar isso.\n\nO problema aparece quando a indústria tenta as duas ao mesmo tempo sem medir nenhuma. Ela aceita o preço do mercado e mantém o custo de uma operação que não foi desenhada para aquele preço.\n\nO que eu tenho visto nas fábricas que atendo: o custo real por peça é desconhecido. Existe o custo do mês dividido pela produção do mês, que mistura produto bom, refugo, hora extra e retrabalho no mesmo bolo.\n\nEsse número não serve para decidir nada. Serve para fechar balanço.\n\nAntes de reagir ao preço do aço, responda três perguntas:\n\n1. Qual é o seu custo por família de produto, não o custo médio da fábrica?\n2. Quanto do seu custo é variável e quanto é fixo estrutural?\n3. Qual é o volume mínimo em que a operação deixa de perder dinheiro?\n\nQuem não responde essas três está negociando preço no escuro. E no escuro, a próxima rodada de importação vai decidir por você.',
          },
        ],
      },
      {
        titulo: 'Aço contido e juros altos desafiam a distribuição de aço no Brasil',
        fonte: 'Portal Siderurgia Brasil',
        url: 'https://siderurgiabrasil.com.br/2026/11/28/aco-contido-e-juros-altos-desafiam-a-distribuicao-de-aco-no-brasil/',
        data_publicacao: '2026-11-28 17:56:46.000Z',
        resumo:
          'Distribuição de aço enfrenta 2026 com juros elevados, consumo enfraquecido e avanço do aço contido, incorporado a produtos importados.',
        termo: termoAcoPlano,
        relevancia: 'alta',
        variantes: [
          {
            canal: canalIG,
            voz: 'eu',
            angulo: 'opiniao',
            publico: 'dono_industria',
            objecao: 'o mercado esta ruim, nao e hora de mexer em nada',
            formato: 'estatico',
            hashtags: '#industria #custos #lean',
            gancho:
              'Todo mundo está esperando o mercado melhorar para arrumar a casa. É exatamente o contrário do que funciona.',
            texto:
              'Todo mundo está esperando o mercado melhorar para arrumar a casa.\n\nÉ exatamente o contrário do que funciona.\n\nJuro alto, consumo fraco e aço importado entrando por baixo. Esse é o retrato de 2026 na distribuição de aço, e ele não vai mudar porque a gente quer.\n\nQuando o mercado está bom, ninguém para a fábrica para medir processo. A demanda esconde o desperdício. Você produz, entrega, fatura e não olha para dentro.\n\nQuando aperta, aparece a conta que ficou escondida: o refugo que ninguém contava, a parada não planejada, o retrabalho que virou rotina, o estoque que ninguém sabe por que está lá.\n\nÉ por isso que eu digo que a casa se arruma na crise. Não porque a crise ensina, mas porque é o único momento em que a empresa tem coragem de olhar.\n\nO que eu faria nesta semana, sem gastar nada:\n\n1. Escolher o produto que mais dá prejuizo e medir o custo real dele\n2. Contar quantas horas a linha ficou parada no mês e por qual motivo\n3. Somar quanto de material virou refugo\n\nTrês números. É isso que separa a fábrica que sai da crise mais forte da que sai devendo.',
          },
          {
            canal: canalLI,
            voz: 'eu',
            angulo: 'prova',
            publico: 'dono_industria',
            objecao: 'ja tentei reduzir custo e o ganho nao se sustentou',
            formato: 'artigo',
            hashtags: '#custos #industria',
            gancho:
              'Juros altos e consumo fraco estão apertando a distribuição de aço. É o cenário exato em que a maioria das reduções de custo falha.',
            texto:
              'Juros altos e consumo fraco estão apertando a distribuição de aço. É o cenário exato em que a maioria das reduções de custo falha.\n\nFalha por um motivo específico: ela foi feita como campanha, não como sistema.\n\nO roteiro é sempre o mesmo. O resultado cai, a diretoria pede corte, cada área entrega uma lista, some tudo, e no mês seguinte o custo está de volta no mesmo lugar. Às vezes maior, porque o corte mexeu em capacidade.\n\nO que muda o jogo não é o tamanho do corte. É o que fica instalado depois dele.\n\nNa prática, três coisas:\n\nPadrão escrito. Como o processo roda no melhor jeito conhecido, com o tempo e o material que deve gastar. Sem isso, cada turno faz de um jeito e o custo varia sem ninguém entender.\n\nMedição visível. O indicador tem que estar no chão, na virada de turno, e não só no relatório da diretoria. Quem opera precisa saber se está ganhando ou perdendo hoje.\n\nRotina de desvio. Quando o indicador sai do padrão, alguém tem que perguntar por quê, no mesmo dia. Não em reunião mensal.\n\nCom esses três, o ganho não depende de heroísmo nem de consultor presente. Ele depende da rotina que ficou.\n\nÉ essa diferença que eu chamo de redução de custo que se sustenta: não a que aparece no mês do projeto, mas a que continua aparecendo doze meses depois, sem ninguém empurrando.',
          },
        ],
      },
    ]

    for (let n = 0; n < noticias.length; n++) {
      const d = noticias[n]

      const noticia = new Record(app.findCollectionByNameOrId('noticias'))
      noticia.set('cliente', cliente.id)
      noticia.set('titulo', d.titulo)
      noticia.set('fonte', d.fonte)
      noticia.set('url', d.url)
      noticia.set('data_publicacao', d.data_publicacao)
      noticia.set('resumo', d.resumo)
      if (d.termo) noticia.set('termo', d.termo)
      noticia.set('relevancia', d.relevancia)
      noticia.set('virou_conteudo', false)
      app.save(noticia)

      for (let v = 0; v < d.variantes.length; v++) {
        const x = d.variantes[v]
        if (!x.canal) continue

        const variante = new Record(app.findCollectionByNameOrId('variantes'))
        variante.set('noticia', noticia.id)
        variante.set('canal', x.canal)
        variante.set('voz', x.voz)
        variante.set('angulo', x.angulo)
        variante.set('publico', x.publico)
        variante.set('objecao', x.objecao)
        variante.set('gancho', x.gancho)
        variante.set('texto', x.texto)
        variante.set('hashtags', x.hashtags)
        variante.set('formato', x.formato)
        variante.set('status', 'rascunho')
        variante.set('texto_gerado_original', x.texto)
        variante.set('disparo_id', 'amostra')
        app.save(variante)
      }
    }
  },
  (app) => {
    // Conteudo de amostra: reverter nao apaga.
  },
)
