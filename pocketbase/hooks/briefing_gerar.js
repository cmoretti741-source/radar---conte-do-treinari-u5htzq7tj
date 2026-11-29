// Gera o briefing de carrossel de uma variante JA aprovada que nao tenha
// briefing. Existe porque o briefing nasceu depois das variantes antigas: elas
// foram geradas sem ele e o Carlos precisa da instrucao para os criativos.
//
// Mesmo template do motor (resposta do agente Conteudo, 28/11):
// CENA + AMBIENTE + LUZ + ENQUADRAMENTO + TOM + O QUE NAO APARECE + 1080x1350
// A IA de imagem gera SO a cena. Texto entra na diagramacao.
// Rosto de pessoa nunca e gerado por IA.
routerAdd('POST', '/backend/v1/briefing/gerar', (e) => {
  if (!(e.auth && e.auth.id)) return e.unauthorizedError('Precisa estar autenticado.')

  const cab = e.requestInfo().body || {}
  const varianteId = String(cab.variante || '')
  if (!varianteId) return e.badRequestError('Informe a variante.')

  // Laminas que o Carlos escreveu a mao. Ele pediu em 28/11: "respeitar o que
  // eu escrevi". Estas voltam intactas — a geracao so preenche o resto.
  const preservar = cab.preservar && cab.preservar.length ? cab.preservar : []
  const mapaPreservado = {}
  for (let i = 0; i < preservar.length; i++) {
    const p = preservar[i]
    if (p && typeof p.n === 'number') mapaPreservado[String(p.n)] = p
  }

  let variante
  try {
    variante = $app.findRecordById('variantes', varianteId)
  } catch (_) {
    return e.notFoundError('Variante nao encontrada.')
  }

  let noticia = null
  try {
    noticia = $app.findRecordById('noticias', variante.getString('noticia'))
  } catch (_) {
    noticia = null
  }

  let marca = {}
  try {
    const canais = $app.findRecordById('canais', variante.getString('canal'))
    const voz = canais.getString('voz')
    const ms = $app.findRecordsByFilter('marcas', "voz = '" + voz + "'", '', 1, 0)
    if (ms.length > 0) {
      const m = ms[0]
      marca = {
        visual_cena: m.getString('visual_cena'),
        visual_estilo: m.getString('visual_estilo'),
        visual_proporcao: m.getString('visual_proporcao'),
        visual_cores: m.getString('visual_cores'),
      }
    }
  } catch (_) {}

  const vozVar = variante.getString('voz')
  const gancho = variante.getString('gancho')
  const textoCorpo = variante.getString('texto')
  const angulo = variante.getString('angulo')
  const tituloNoticia = noticia ? noticia.getString('titulo') : ''
  const fonteNoticia = noticia ? noticia.getString('fonte') : ''
  const resumoNoticia = noticia ? String(noticia.getString('resumo')).substring(0, 400) : ''

  const tipoCena = marca.visual_cena || 'fabrica_real'
  const estilo = marca.visual_estilo || 'foto_real'
  const proporcao = marca.visual_proporcao || '4:5'
  const cores = marca.visual_cores || ''
  const ehEu = vozVar === 'eu'
  const querImagem = tipoCena !== 'tipografico'

  function montarCena(tema, comPessoa) {
    let base = String(tema)
    if (estilo === 'foto_tratada_escura') {
      base += ' Luz industrial fria, contraste alto, tratamento escuro.'
    } else if (estilo === 'ilustracao_limpa') {
      base += ' Ilustracao vetorial limpa, sem textura, paleta reduzida.'
    } else {
      base += ' Luz industrial fria, sem sol direto. Parece registro real, nao peca publicitaria.'
    }
    base += ' Plano medio, profundidade de campo, camera na altura do olho.'
    if (comPessoa && ehEu) {
      base += ' FOTO REAL DO CARLOS a inserir — nao gerar pessoa por IA.'
    } else {
      base += ' Sem pessoas, sem logo, sem texto.'
    }
    base +=
      ' ' +
      (proporcao === '4:5' ? '1080x1350' : proporcao === '1:1' ? '1080x1080' : '1080x1920') +
      '.'
    return base
  }

  function lamina(n, papel, texto, imagem, instrucao) {
    return { n: n, papel: papel, texto: texto, imagem: imagem, instrucao: instrucao }
  }

  // Quebra o corpo do post em ideias, uma por lamina. O texto ja existe e ja
  // foi aprovado: aqui so distribuimos, sem reescrever.
  const paragrafos = textoCorpo
    .split(/\n+/)
    .map(function (p) {
      return p.trim()
    })
    .filter(function (p) {
      return p.length > 0
    })

  const ideias = []
  for (let i = 0; i < paragrafos.length && ideias.length < 4; i++) ideias.push(paragrafos[i])
  while (ideias.length < 3) ideias.push('')

  // CENA TEM QUE SER CENA, NAO CONCEITO. Repetir o titulo ("cena industrial
  // que represente o assunto: <manchete>") nao gera imagem: toda ferramenta
  // devolve algo generico. O agente Conteudo foi explicito: "estoque parado"
  // nao gera; "pilhas de pecas em pallets num corredor de galpao" gera.
  // Entao a cena vem de uma chamada de IA que descreve objeto e lugar.
  let cenasIA = []
  if (querImagem) {
    try {
      const pedido =
        'Voce descreve CENAS para geracao de imagem de carrossel B2B industrial.\n' +
        'Devolva exatamente 3 linhas, uma por cena, sem numeracao, sem comentario.\n' +
        'Cada linha: OBJETO CONCRETO + LUGAR + LUZ + ENQUADRAMENTO + TOM DOCUMENTAL.\n' +
        'PROIBIDO: pessoa, rosto, mao, logo, texto na imagem, conceito abstrato, metafora.\n' +
        'PROIBIDO comecar com "Cena de" ou "Imagem de". Comece pelo objeto.\n' +
        'Maximo 45 palavras por linha. Portugues do Brasil.\n\n' +
        'CONTEXTO (use o assunto, nao copie a frase):\n' +
        'Titulo: ' +
        tituloNoticia +
        '\n' +
        'Resumo: ' +
        resumoNoticia +
        '\n' +
        'Gancho do post: ' +
        gancho +
        '\n\n' +
        'Cena 1 (capa, plano amplo do ambiente):\n' +
        'Cena 2 (detalhe do problema dentro da operacao):\n' +
        'Cena 3 (material ou ativo parado / acumulado):'
      const r = $ai.chat({
        model: 'reasoning',
        messages: [{ role: 'user', content: pedido }],
      })
      let txt = ''
      if (r && r.choices && r.choices[0] && r.choices[0].message) {
        txt = String(r.choices[0].message.content || '')
      }
      cenasIA = txt
        .split(/\n+/)
        .map(function (l) {
          return l
            .replace(/^[-*\d.\s)]+/, '')
            .replace(/^Cena \d+\s*[:\-]\s*/i, '')
            .trim()
        })
        .filter(function (l) {
          return l.length > 20
        })
    } catch (_) {
      cenasIA = []
    }
  }

  function cenaDe(indice, alternativa) {
    const bruta = cenasIA.length > indice ? cenasIA[indice] : alternativa
    return montarCena(bruta, false)
  }

  const laminas = []
  laminas.push(
    lamina(
      1,
      'capa',
      gancho,
      querImagem
        ? cenaDe(0, 'Corredor de galpao industrial com estrutura metalica ao fundo.')
        : 'fundo solido' + (cores ? ' na cor ' + cores : '') + ', frase grande centralizada',
      'A imagem nao leva texto. Capa reprovada se servisse a qualquer outro consultor do mesmo tema.',
    ),
  )
  laminas.push(
    lamina(
      2,
      'contexto',
      'O fato: ' + tituloNoticia,
      querImagem
        ? cenaDe(1, 'Bancada de trabalho industrial com ferramentas e cavacos de metal.')
        : 'fundo solido, texto grande, sem imagem',
      'Uma ideia por lamina. Se precisar de "e" ou "mas", sao duas laminas.',
    ),
  )
  laminas.push(
    lamina(
      3,
      'leitura',
      ideias[0] || 'O que isso significa para quem opera',
      'tipografico: frase de impacto sobre fundo solido' + (cores ? ' na cor ' + cores : ''),
      'Aqui entra a opiniao — e o que diferencia esta peca.',
    ),
  )
  laminas.push(
    lamina(
      4,
      'consequencia',
      ideias[1] || 'O custo de ignorar',
      querImagem
        ? cenaDe(2, 'Pilhas de material acumulado em pallets no canto de um galpao industrial.')
        : 'fundo solido, texto grande',
      'Sem numero inventado. Se nao ha numero real, escreva sem numero.',
    ),
  )
  laminas.push(
    lamina(
      5,
      'virada',
      ideias[2] || 'O que fazer diferente',
      'tipografico: passo ou contramedida em texto grande',
      'Acao concreta, nao conselho generico.',
    ),
  )
  laminas.push(
    lamina(
      6,
      'assinatura',
      ideias[3] || 'Minha leitura como quem esta no chao de fabrica',
      ehEu
        ? montarCena('Ambiente industrial real, sem pessoas.', true)
        : 'fundo solido com assinatura da marca',
      ehEu
        ? 'Se a lamina pede o Carlos, e FOTO REAL, nunca gerada por IA.'
        : 'Voz "nos": assinatura Treinari.',
    ),
  )
  laminas.push(
    lamina(
      7,
      'cta',
      'Falar no WhatsApp',
      'tipografico: fundo solido com assinatura e contato',
      'CTA leva a wa.me/5511939037460 com texto pre-preenchido. Nunca "link na bio".',
    ),
  )

  // Devolve a lamina preservada, se o Carlos escreveu nela. A comparacao e pelo
  // numero da lamina, que e o que a tela manda.
  function comPreservado(ls) {
    const saida = []
    for (let i = 0; i < ls.length; i++) {
      const atual = ls[i]
      const antiga = mapaPreservado[String(atual.n)]
      if (antiga) {
        saida.push({
          n: atual.n,
          papel: antiga.papel || atual.papel,
          texto: antiga.texto !== undefined ? antiga.texto : atual.texto,
          imagem: antiga.imagem !== undefined ? antiga.imagem : atual.imagem,
          instrucao: antiga.instrucao !== undefined ? antiga.instrucao : atual.instrucao,
          preservada: true,
        })
      } else {
        saida.push(atual)
      }
    }
    return saida
  }

  const laminasFinais = comPreservado(laminas)

  const briefing = {
    formato: 'carrossel',
    proporcao: proporcao,
    total_laminas: laminasFinais.length,
    imagens_a_gerar: laminasFinais.filter(function (l) {
      return l.imagem && l.imagem.indexOf('1080x') >= 0
    }).length,
    cor_base: cores,
    angulo: angulo,
    voz: vozVar,
    fonte_noticia: { veiculo: fonteNoticia, titulo: tituloNoticia, resumo: resumoNoticia },
    regras: [
      'A IA de imagem gera SO a cena. O texto entra na diagramacao.',
      'Nunca gerar rosto de pessoa por IA. Carlos, quando aparece, e foto real.',
      'Uma ideia por lamina.',
      'Nenhum numero que nao esteja na noticia.',
      'Capa que anunciasse o assunto em vez do resultado esta reprovada.',
    ],
    laminas: laminasFinais,
  }

  variante.set('briefing_carrossel', briefing)
  try {
    $app.save(variante)
  } catch (err) {
    return e.badRequestError('Nao consegui salvar o briefing: ' + String(err))
  }

  return e.json(200, { ok: true, briefing: briefing })
})
