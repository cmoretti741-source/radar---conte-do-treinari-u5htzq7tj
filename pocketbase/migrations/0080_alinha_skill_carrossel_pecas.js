// ALINHA A SKILL DO CARROSSEL COM AS PEÇAS DO CADASTRO (pedido do Carlos).
//
// O PROBLEMA
//   A skill "Carrossel SPIN Lean Treinari v3" guiava a distribuição do texto por
//   rótulos genéricos de estrutura (Fato, Problema, Caminho, Fechamento) que não
//   existem no cadastro: as peças reais são capa, contexto, leitura, consequencia,
//   virada, assinatura, cta. Resultado: o texto saía encaixado na lâmina errada.
//
// O QUE ESTA MIGRAÇÃO FAZ (só para o tipo "carrossel")
//   1. Reescreve a skill para a v4: o conteúdo do briefing é mapeado DIRETAMENTE
//      sobre as 7 peças do cadastro, pela NATUREZA do conteúdo (a "consequencia"
//      recebe conteúdo de consequência, a "capa" recebe o gancho...). O SPIN
//      continua valendo APENAS como lógica interna de argumentação — nunca como
//      rótulo ou nome de bloco.
//   2. Alinha a receita (instrucao_por_papel) com as MESMAS 7 peças, mantendo
//      max_palavras_peca = 25, e sobe receita_versao quando algo muda.
//
// SOBERANIA: as Regras de texto globais prevalecem sobre skill e receita — a nova
// skill declara isso explicitamente na seção "## Soberania".
//
// IDEMPOTÊNCIA
//   - Skill: só substitui quando a skill ainda é a v3 canônica (contém
//     "SPIN Lean Treinari v3") ou está vazia, e ainda não é a v4. Skill editada
//     pelo dono (sem a marca v3) não é tocada.
//   - Receita: só troca a instrução de um papel quando o valor atual ainda é o
//     texto semeado pela 0076 (ou vazio). Instrução editada pelo dono permanece.
//   - receita_versao só sobe quando a receita de fato mudou; rodar de novo é
//     no-op.
migrate(
  (app) => {
    // ------------------------------------------------------------------
    // 1) Skill v4: mapa direto sobre as 7 peças do cadastro
    // ------------------------------------------------------------------
    const MARCA_NOVA = 'Carrossel Treinari v4'
    const MARCA_VELHA = 'SPIN Lean Treinari v3'

    const NOVA_SKILL = [
      '# ' + MARCA_NOVA + ' — peças do cadastro',
      '',
      '## Objetivo',
      'Transformar notícia em carrossel Instagram/LinkedIn conectado ao lean da',
      'Treinari, distribuindo o conteúdo do briefing DIRETAMENTE sobre as peças',
      'cadastradas: capa, contexto, leitura, consequencia, virada, assinatura, cta.',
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
      '- virada -> recebe a ação concreta do texto aprovado: o que fazer',
      '  diferente, nunca conselho genérico.',
      '- assinatura -> quem assina: Carlos Moretti (voz "eu", FOTO REAL, nunca',
      '  gerada por IA) ou Treinari (voz "nós").',
      '- cta -> chamada em TEXTO na última lâmina, sem telefone, link, @ ou QR',
      '  code na imagem.',
      '',
      'Uma ideia por peça: se precisar de "e" ou "mas", são duas peças. Cada peça',
      'respeita o limite de palavras da receita do tipo (padrão: 25 por peça).',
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
      '## Proibido na imagem',
      '- Nenhum contato escrito na peça: número de telefone, endereço de site,',
      '  arroba de perfil ou QR code.',
      '- O contato vive FORA da imagem: na legenda do post, na bio ou no',
      '  comentário.',
      '- O CTA da última lâmina é uma chamada em TEXTO ("Chama no WhatsApp"),',
      '  nunca o número.',
      '- Nunca gerar rosto de pessoa por IA.',
      '- Nenhum número que não esteja na notícia.',
      '',
      '## Montagem',
      'A IA de imagem gera a lâmina inteira: cena, texto exato entre aspas,',
      'tipografia e posição no terço inferior. Cena é objeto concreto + lugar +',
      'luz + enquadramento, nunca conceito. Só as peças marcadas em',
      '"Peças que levam imagem" recebem cena gerada; as demais são tipográficas.',
    ].join('\n')

    // ------------------------------------------------------------------
    // 2) Receita alinhada com as MESMAS 7 peças
    //    Só troca quando o valor atual ainda é o semeado pela 0076 (ou vazio).
    // ------------------------------------------------------------------
    const ANTIGAS = {
      capa: 'A imagem nao leva texto. Capa reprovada se servisse a qualquer outro consultor do mesmo tema.',
      contexto: 'Uma ideia por peca. Se precisar de "e" ou "mas", sao duas pecas.',
      leitura: 'Aqui entra a opiniao — e o que diferencia esta peca.',
      consequencia: 'Sem numero inventado. Se nao ha numero real, escreva sem numero.',
      virada: 'Acao concreta, nao conselho generico.',
    }
    const NOVAS = {
      capa: 'Recebe o GANCHO aprovado: o resultado, nao o assunto. A imagem da capa nao leva texto; capa reprovada se servisse a qualquer outro consultor do mesmo tema.',
      contexto:
        'Recebe o fato da noticia que sustenta o gancho (dado real, fonte, numero da materia). Uma ideia por peca.',
      leitura:
        'Recebe a opiniao/leitura de quem opera que ja esta no texto aprovado — o que isso significa na pratica.',
      consequencia:
        'Recebe o trecho de consequencia ou custo de ignorar (o que acontece se nada mudar). Sem numero inventado: se nao ha numero real, escreva sem numero.',
      virada:
        'Recebe a acao concreta do texto aprovado: o que fazer diferente, nunca conselho generico.',
    }

    function chave(s) {
      return String(s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]/g, '')
    }

    let skills = 0
    let receitas = 0
    let tipos
    try {
      tipos = app.findRecordsByFilter('tipos_criativo', '', '', 500, 0)
    } catch (err) {
      console.log('skill_carrossel: tipos_criativo indisponivel, nada a fazer: ' + String(err))
      return
    }

    for (let i = 0; i < tipos.length; i++) {
      const t = tipos[i]
      if (chave(t.getString('nome')).indexOf('carrossel') < 0) continue

      // ---- Skill ----
      const skill = String(t.getString('skill') || '')
      const ehV3 = skill.indexOf(MARCA_VELHA) >= 0
      const ehNova = skill.indexOf(MARCA_NOVA) >= 0
      if (!ehNova && (ehV3 || skill.trim() === '')) {
        t.set('skill', NOVA_SKILL)
        app.save(t)
        skills++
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

      Object.keys(NOVAS).forEach(function (papel) {
        const atual = mapa[papel]
        const atualTxt =
          typeof atual === 'string'
            ? atual
            : atual && typeof atual === 'object'
              ? atual.eu || ''
              : ''
        const antiga = ANTIGAS[papel]
        // Troca só se o valor atual é o texto antigo canônico (ou vazio).
        if (atualTxt.trim() === '' || atualTxt === antiga) {
          mapa[papel] = NOVAS[papel]
          mudou = true
        }
      })

      // Teto de palavras por peça: o carrossel é lâmina de feed — 25 palavras.
      const teto = Number(receita.distribuicao.max_palavras_peca)
      if (isNaN(teto) || teto <= 0) {
        receita.distribuicao.max_palavras_peca = 25
        mudou = true
      }

      if (mudou) {
        receita.origem = 'alinhada com as pecas do cadastro (skill v4)'
        receita.atualizada_em = new Date().toISOString()
        const versao = (Number(t.get('receita_versao')) || 0) + 1
        t.set('receita', receita)
        t.set('receita_versao', versao)
        app.save(t)
        receitas++
        console.log('skill_carrossel: receita de "' + t.getString('nome') + '" -> versao ' + versao)
      }
    }

    console.log(
      'skill_carrossel: ' +
        String(skills) +
        ' skill(ns) reescritas para a v4, ' +
        String(receitas) +
        ' receita(s) atualizada(s)',
    )
  },
  (app) => {
    // Dado de configuração: reverter não desfaz skill/receita que o dono pode
    // já ter editado pela tela. A v3 antiga não é restaurada de propósito —
    // ela é a causa do encaixe errado.
  },
)
