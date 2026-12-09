// CARROSSEL v5 — DECISÃO DO CARLOS (09/12), sobre a v4 da migração 0080.
//
// O QUE MUDA (pedido verbatim do Carlos):
//   1. A peça "assinatura" é ELIMINADA do carrossel — nunca mais. Nem foto do
//      Carlos (real ou gerada por IA), nem nome "Carlos Moretti" ou "Treinari"
//      renderizado como texto em imagem. A skill proíbe explicitamente.
//   2. O carrossel passa a ter NO MÁXIMO 5 lâminas: capa, contexto, leitura,
//      consequencia, cta. A peça "virada" também sai — o cta passa a pedir
//      AÇÃO CONCRETA + CHAMADA (absorve a virada).
//   3. Lâminas somente texto (leitura e cta, que continuam tipográficas) devem
//      ter layout tipográfico com espaçamento de linha AMPLO (entrelinha
//      1,4–1,6) e muito respiro — no template de imagem da config.
//   4. Mantém: papeis_com_imagem = capa, contexto, consequencia; ≤ 25 palavras
//      por lâmina; SPIN só como lógica interna (nunca rótulo); soberania das
//      Regras de texto globais.
//
// IDEMPOTÊNCIA (mesma disciplina da 0080): só aplica quando skill e receita
// ainda estão no texto canônico v4. Skill/receita editadas pelo dono NÃO são
// tocadas — a marca v4 ("Carrossel Treinari v4") é o teste.
//
// A RECEITA: para cada peça, a instrução só troca quando o valor atual ainda é
// o texto canônico (o semeado pela 0076/0080) ou vazio. E as entradas de
// assinatura/virada são REMOVIDAS do mapa e de midia_por_papel — nunca de uma
// receita que o dono mexeu em outra coisa (a remoção é por CHAVE canônica).
migrate(
  (app) => {
    // ------------------------------------------------------------------
    // 1) Skill v5
    // ------------------------------------------------------------------
    const MARCA_NOVA = 'Carrossel Treinari v5'
    const MARCA_VELHA = 'Carrossel Treinari v4'

    const NOVA_SKILL = [
      '# ' + MARCA_NOVA + ' — peças do cadastro',
      '',
      '## Objetivo',
      'Transformar notícia em carrossel Instagram/LinkedIn conectado ao lean da',
      'Treinari, distribuindo o conteúdo do briefing DIRETAMENTE sobre as peças',
      'cadastradas: capa, contexto, leitura, consequencia, cta. Máximo 5 lâminas.',
      '',
      '## Regra de distribuição (a mais importante)',
      'Cada peça recebe conteúdo pela NATUREZA do que está escrito no texto',
      'aprovado — nunca por ordem de parágrafo e nunca por rótulo de estrutura:',
      '- capa -> recebe o GANCHO aprovado: o resultado, não o assunto. A imagem da',
      '  capa não leva texto; capa reprovada se servisse a qualquer outro',
      '  consultor do mesmo tema.',
      '- contexto -> recebe o fato da notícia que sustenta o gancho (dado real,',
      '  fonte, número que está na matéria).',
      '- leitura -> recebe a opinião/leitura de quem opera que já está no texto',
      '  aprovado: o que isso significa na prática.',
      '- consequencia -> recebe o trecho de consequência ou custo de ignorar (o',
      '  que acontece se nada mudar). Sem número inventado: se não há número',
      '  real, escreve sem número.',
      '- cta -> fecha o carrossel com AÇÃO CONCRETA + CHAMADA: o que fazer',
      '  diferente (a ação do texto aprovado, nunca conselho genérico) e a',
      '  chamada para o próximo passo ("Chama no WhatsApp"), em TEXTO. Sem',
      '  telefone, link, @ ou QR code na imagem.',
      '',
      'Uma ideia por peça: se precisar de "e" ou "mas", são duas peças. Cada peça',
      'respeita o limite de palavras da receita do tipo (padrão: 25 por lâmina).',
      'O carrossel tem NO MÁXIMO 5 lâminas — nunca criar peça além das cinco.',
      '',
      '## PROIBIDO — a peça assinatura não existe mais',
      '- NUNCA usar a peça "assinatura" — ela foi eliminada deste tipo.',
      '- SEM foto do Carlos em hipótese alguma: nem foto real, nem gerada por IA.',
      '- SEM o nome "Carlos Moretti" ou "Treinari" renderizado como texto dentro',
      '  de qualquer imagem. A marca vive na legenda, na bio e no perfil — nunca',
      '  na lâmina.',
      '- Nunca gerar rosto de pessoa por IA (vale para todo o carrossel).',
      '',
      '## SPIN',
      'A sequência SPIN vale APENAS como lógica interna de argumentação — como o',
      'texto convence DENTRO de uma peça. Ela NUNCA vira rótulo, título ou nome de',
      'peça, lâmina ou bloco: o nome de cada peça é sempre o do cadastro acima.',
      '',
      '## Soberania',
      'As Regras de texto globais (aba Regras de texto da Configuração) prevalecem',
      'sobre esta skill em caso de conflito — inclusive sobre esta seção.',
      '',
      '## Lâmina somente texto (tipográfica)',
      'As lâminas sem cena (leitura e cta) têm layout tipográfico com MUITO',
      'respiro: entrelinha ampla (1,4 a 1,6), margens generosas, poucas palavras',
      'por linha. Fundo liso, sem ornamento.',
      '',
      '## Proibido na imagem',
      '- Nenhum contato escrito na peça: número de telefone, endereço de site,',
      '  arroba de perfil ou QR code.',
      '- O contato vive FORA da imagem: na legenda do post, na bio ou no',
      '  comentário.',
      '- O CTA da última lâmina é uma chamada em TEXTO ("Chama no WhatsApp"),',
      '  nunca o número.',
      '- Nenhum número que não esteja na notícia.',
      '',
      '## Montagem',
      'A IA de imagem gera a lâmina inteira: cena, texto exato entre aspas,',
      'tipografia e posição no terço inferior. Cena é objeto concreto + lugar +',
      'luz + enquadramento, nunca conceito. Só as peças marcadas em',
      '"Peças que levam imagem" (capa, contexto, consequencia) recebem cena',
      'gerada; leitura e cta são tipográficas, com entrelinha 1,4–1,6.',
    ].join('\n')

    // ------------------------------------------------------------------
    // 2) Receita v3: 5 peças, cta absorve a virada.
    //    Só troca quando o valor atual ainda é o texto canônico (ou vazio).
    // ------------------------------------------------------------------
    const CANONICAS = {
      capa: 'Recebe o GANCHO aprovado: o resultado, nao o assunto. A imagem da capa nao leva texto; capa reprovada se servisse a qualquer outro consultor do mesmo tema.',
      contexto:
        'Recebe o fato da noticia que sustenta o gancho (dado real, fonte, numero da materia). Uma ideia por peca.',
      leitura:
        'Recebe a opiniao/leitura de quem opera que ja esta no texto aprovado — o que isso significa na pratica.',
      consequencia:
        'Recebe o trecho de consequencia ou custo de ignorar (o que acontece se nada mudar). Sem numero inventado: se nao ha numero real, escreva sem numero.',
      // Textos canônicos das peças que SAEM: só removemos a entrada quando o
      // dono não editou a instrução (o valor ainda é o semeado).
      virada:
        'Recebe a acao concreta do texto aprovado: o que fazer diferente, nunca conselho generico.',
      assinatura: {
        eu: 'Se a peca pede o Carlos, e FOTO REAL, nunca gerada por IA.',
        nos: 'Voz "nos": assinatura Treinari.',
      },
    }

    const NOVAS = {
      capa: CANONICAS.capa,
      contexto: CANONICAS.contexto,
      leitura: CANONICAS.leitura,
      consequencia: CANONICAS.consequencia,
      cta: 'Fecha o carrossel com ACAO CONCRETA + CHAMADA: o que fazer diferente (do texto aprovado, nunca conselho generico) e a chamada em TEXTO para o proximo passo. Proibido numero de telefone, link, @ ou QR code na imagem.',
    }

    function chave(s) {
      return String(s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]/g, '')
    }

    // Iguala instruções preservando acentos/pontuação para comparação canônica.
    function mesmoTexto(a, b) {
      return chave(typeof a === 'string' ? a : JSON.stringify(a)) === chave(b)
    }

    let skills = 0
    let receitas = 0
    let tipos
    try {
      tipos = app.findRecordsByFilter('tipos_criativo', '', '', 500, 0)
    } catch (err) {
      console.log('skill_carrossel_v5: tipos_criativo indisponivel, nada a fazer: ' + String(err))
      return
    }

    for (let i = 0; i < tipos.length; i++) {
      const t = tipos[i]
      if (chave(t.getString('nome')).indexOf('carrossel') < 0) continue

      // ---- Skill: só substitui a v4 canônica (ou vazia); editada pelo dono, não mexe ----
      const skill = String(t.getString('skill') || '')
      const ehV4 = skill.indexOf(MARCA_VELHA) >= 0
      const ehV5 = skill.indexOf(MARCA_NOVA) >= 0
      if (!ehV5 && (ehV4 || skill.trim() === '')) {
        t.set('skill', NOVA_SKILL)
        app.save(t)
        skills++
        console.log('carrossel_v5: skill de "' + t.getString('nome') + '" reescrita para a v5')
      }

      // ---- Estrutura: papeis, papeis_com_imagem, midia_por_papel ----
      // Só mexe quando a estrutura ainda é a v4 canônica (7 peças); se o dono
      // já mudou a sequência, não é sobrescrita.
      const papeis = String(t.getString('papeis') || '')
        .split(',')
        .map(function (p) {
          return p.trim()
        })
        .filter(function (p) {
          return p !== ''
        })
      const papeisChave = papeis.map(chave)
      const estruturaV4 =
        papeisChave.length === 7 &&
        papeisChave.indexOf('capa') === 0 &&
        papeisChave.indexOf('cta') === 6

      const papeisComImagem = String(t.getString('papeis_com_imagem') || '')
        .split(',')
        .map(function (p) {
          return p.trim()
        })
        .filter(function (p) {
          return p !== ''
        })
      const pciChave = papeisComImagem.map(chave)
      const pciV4 =
        pciChave.length === 3 &&
        pciChave.indexOf('assinatura') < 0 &&
        pciChave.indexOf('virada') < 0

      if (estruturaV4) {
        const novosPapeis = papeis.filter(function (p) {
          const k = chave(p)
          return k !== 'assinatura' && k !== 'virada'
        })
        t.set('papeis', novosPapeis.join(','))
        if (!pciV4) {
          // papeis_com_imagem fora do canônico: normaliza para o pedido do Carlos.
          t.set('papeis_com_imagem', 'capa,contexto,consequencia')
        }
        const midia = t.get('midia_por_papel')
        let objMidia = null
        try {
          if (midia !== null && midia !== undefined && String(midia) !== '') {
            objMidia = JSON.parse(String(midia))
          }
        } catch (_) {
          objMidia = null
        }
        if (objMidia && typeof objMidia === 'object' && !Array.isArray(objMidia)) {
          delete objMidia.assinatura
          delete objMidia.virada
          // Garante as chaves das 5 peças finais.
          const papeisFinais = novosPapeis.map(chave)
          for (let j = 0; j < papeisFinais.length; j++) {
            const p = novosPapeis[j]
            if (objMidia[p] === undefined) objMidia[p] = ''
          }
          t.set('midia_por_papel', JSON.stringify(objMidia))
        }
        app.save(t)
        console.log('carrossel_v5: estrutura de "' + t.getString('nome') + '" -> 5 lâminas')
      }

      // ---- Receita ----
      let receita = null
      try {
        const bruto = t.get('receita')
        if (bruto !== null && bruto !== undefined && String(bruto) !== '') {
          receita = JSON.parse(String(bruto))
        }
      } catch (_) {
        receita = null
      }
      if (!receita || typeof receita !== 'object') receita = {}
      if (!receita.distribuicao || typeof receita.distribuicao !== 'object') {
        receita.distribuicao = {}
      }
      if (
        !receita.instrucao_por_papel ||
        typeof receita.instrucao_por_papel !== 'object' ||
        Array.isArray(receita.instrucao_por_papel)
      ) {
        receita.instrucao_por_papel = {}
      }

      const mapa = receita.instrucao_por_papel
      let mudou = false

      // Teto de palavras por peça: o carrossel é lâmina de feed — 25 palavras.
      const teto = Number(receita.distribuicao.max_palavras_peca)
      if (isNaN(teto) || teto <= 0) {
        receita.distribuicao.max_palavras_peca = 25
        mudou = true
      }

      // cta: troca só se o valor atual é o canônico (o semeado pela 0076) ou vazio.
      const ctaAtual = mapa.cta
      const ctaTxt =
        typeof ctaAtual === 'string'
          ? ctaAtual
          : ctaAtual && typeof ctaAtual === 'object'
            ? ctaAtual.eu || ''
            : ''
      const ctaCanonico =
        'CTA e chamada em TEXTO na peca. Proibido numero de telefone, link ou @ na imagem.'
      if (ctaTxt.trim() === '' || mesmoTexto(ctaAtual, ctaCanonico)) {
        mapa.cta = NOVAS.cta
        mudou = true
      }

      // assinatura/virada: REMOVE a entrada quando o valor ainda é o canônico
      // (o dono não editou). Instrução editada pelo dono permanece no mapa —
      // sem efeito, porque o papel não existe mais na estrutura.
      ;['assinatura', 'virada'].forEach(function (papel) {
        const atual = mapa[papel]
        const canonico = CANONICAS[papel]
        if (atual === undefined || atual === null) return
        if (typeof canonico === 'object') {
          // {eu, nos}: remove quando as duas vozes ainda são as canônicas.
          if (
            atual &&
            typeof atual === 'object' &&
            !Array.isArray(atual) &&
            mesmoTexto(atual.eu || '', canonico.eu) &&
            mesmoTexto(atual.nos || '', canonico.nos)
          ) {
            delete mapa[papel]
            mudou = true
          }
          return
        }
        if (mesmoTexto(atual, canonico)) {
          delete mapa[papel]
          mudou = true
        }
      })

      if (mudou) {
        receita.origem = 'carrossel v5 — 5 lâminas, sem assinatura (cta absorve a virada)'
        receita.atualizada_em = new Date().toISOString()
        const versao = (Number(t.get('receita_versao')) || 0) + 1
        t.set('receita', receita)
        t.set('receita_versao', versao)
        app.save(t)
        receitas++
        console.log('carrossel_v5: receita de "' + t.getString('nome') + '" -> versao ' + versao)
      }
    }

    // ------------------------------------------------------------------
    // 3) Template tipográfico: entrelinha 1,4–1,6 nas lâminas somente texto.
    //    Só troca quando o template ainda é o canônico semeado pela 0078 —
    //    template editado pelo dono NÃO é tocado.
    // ------------------------------------------------------------------
    const TIPOM_CANTIGO =
      'Editorial vertical {aspect_ratio} Instagram post. Flat solid {cor_fundo} background, ' +
      'smooth even lighting, no photographic scene, no decorative lines, shapes or ornaments ' +
      'in the background.'
    const TIPOM_NOVO =
      'Editorial vertical {aspect_ratio} Instagram post. Flat solid {cor_fundo} background, ' +
      'smooth even lighting, no photographic scene, no decorative lines, shapes or ornaments ' +
      'in the background. Generous line spacing between 1.4 and 1.6, wide margins, ' +
      'few words per line, lots of breathing room — typographic layout only.'
    try {
      const cfgs = app.findRecordsByFilter('config_geracao_imagem', '', '', 10, 0)
      for (let c = 0; c < cfgs.length; c++) {
        const cfg = cfgs[c]
        const atual = String(cfg.getString('template_tipografico') || '')
        if (atual.trim() === '' || atual.trim() === TIPOM_CANTIGO.trim()) {
          cfg.set('template_tipografico', TIPOM_NOVO)
          app.save(cfg)
          console.log('carrossel_v5: template_tipografico atualizado (entrelinha 1,4-1,6)')
        }
      }
    } catch (_) {
      // Sem coleção config_geracao_imagem: nada a fazer aqui.
    }

    console.log(
      'carrossel_v5: ' +
        String(skills) +
        ' skill(ns) reescritas para a v5, ' +
        String(receitas) +
        ' receita(s) atualizada(s)',
    )
  },
  (app) => {
    // Dado de configuração: reverter não desfaz skill/receita/estrutura que o
    // dono pode já ter editado pela tela. A v4 não é restaurada de propósito —
    // a assinatura foi eliminada por decisão do Carlos.
  },
)
