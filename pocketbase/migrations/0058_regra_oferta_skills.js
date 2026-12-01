// PADRONIZA A REGRA DE OFERTA NAS 6 SKILLS (ordem do Carlos, 01/12).
//
// Palavra dele: "A menos que eu peça, não colocar textos do tipo 'Comente
// EFICIÊNCIA e receba grátis nosso guia prático de redução de custos para a
// indústria'. Não ofereça nada, se eu não mandar que o faça."
//
// O que estava errado: as skills MANDAM fechar com CTA. O carrossel pede
// "slide final: CTA único e explícito", "se for automação por palavra-chave,
// dizer exatamente a palavra e o que a pessoa recebe"; a legenda pede CTA;
// o checklist cobra "há CTA intermediário e um único CTA final?". Ou seja: eu
// ensinei a IA a SEMPRE oferecer algo. Ela obedeceu e inventou uma oferta que
// ninguém pediu — um guia grátis que pode não existir.
//
// Esta migration:
//   1. insere o bloco "REGRA DE OFERTA" como PRIMEIRA seção depois do
//      Objetivo, porque regra que aparece depois de cinco incentivos ao CTA
//      perde para eles;
//   2. reescreve as linhas que MANDAM CTA, para descreverem o formato sem
//      exigir oferta.
//
// Idempotente: o bloco tem marcador e não é inserido duas vezes.
migrate(
  (app) => {
    const MARCA = 'REGRA DE OFERTA — NÃO OFERECER NADA'

    const BLOCO = [
      '## ' + MARCA + ' (obrigatória, vale acima das outras)',
      'Não ofereça nada. Nem guia, e-book, planilha, checklist, diagnóstico',
      'gratuito, mentoria ou "material exclusivo". Nem "comente PALAVRA e',
      'receba", nem "chama no WhatsApp", nem "link na bio", nem convite para',
      'conversar. Se o Carlos não mandou oferecer, o texto não oferece.',
      'A peça termina no conteúdo: o último bloco fecha a ideia e para.',
      '',
      'Por quê: oferta inventada promete material que pode não existir e gasta',
      'a atenção de quem lê sem devolver nada. O que se publica é o argumento,',
      'não a promoção.',
      '',
      'O CTA só entra quando o pedido daquela peça disser qual é. Sem esse',
      'pedido, escreva o fechamento sem chamada nenhuma.',
    ].join('\n')

    // Linhas que MANDAM CTA e precisam virar descritivas, uma a uma.
    // [procurar, trocar] — só aplica se achar exatamente.
    const LINHAS = [
      [
        '- Slide final: CTA único e explícito. Se for automação por palavra-chave, dizer exatamente a palavra e o que a pessoa recebe.',
        '- Slide final: fecha a ideia com a conclusão que o leitor pode usar. Sem oferta e sem chamada, salvo pedido explícito.',
      ],
      [
        '8. Fechamento com uma única ação clara. Múltiplos CTAs anulam-se.',
        '8. Fechamento com uma conclusão clara. Não feche pedindo ação: a peça entrega o que prometeu na capa.',
      ],
      [
        '- 3 a 5 linhas: reforço do gancho, contexto rápido e CTA.',
        '- 3 a 5 linhas: reforço do gancho e contexto rápido. Sem oferta e sem pedido de comentário.',
      ],
      [
        '7. Há CTA intermediário e um único CTA final?',
        '7. A peça fecha com conclusão utilizável, sem oferta inventada?',
      ],
      [
        '- Carrossel longo com CTA só no final: quem não chega ao fim nunca vê a oferta.',
        '- Carrossel longo que só conclui no final: quem não chega ao fim perde o argumento.',
      ],
      [
        '- CTA mecânico que gera comentário vazio ("comente KIT") sem construir conversa real; se usar, medir como conversão de funil, não como engajamento.',
        '- Pedido de comentário com palavra-chave ("comente KIT") para entregar material: proibido. Inventa oferta e gera comentário vazio.',
      ],
      [
        '- Slide intermediário de retenção (por volta do slide 4): reengajamento, resumo parcial ou CTA leve de salvar/compartilhar.',
        '- Slide intermediário de retenção (por volta do slide 4): reengajamento ou resumo parcial do que já foi entregue.',
      ],
      [
        '- O CTA da ultima lamina e uma chamada em TEXTO ("Chama no WhatsApp"), nunca o numero.',
        '- A última lâmina fecha a ideia. Se houver chamada pedida pelo Carlos, ela é em TEXTO, nunca o número.',
      ],
      [
        '7. Alinhamento entre público atraído e oferta. Tema de massa atrai massa; se a oferta é específica, a ponte precisa estar explícita na capa ou no slide 2.',
        '7. Alinhamento entre a capa e o que a peça entrega. A capa não promete nada que o corpo não cumpra.',
      ],
      [
        '8. O público atraído pela capa é compatível com a oferta do final?',
        '8. A capa promete exatamente o que a peça entrega?',
      ],
      [
        'Se faltar informação essencial (tema, público, oferta final), perguntar antes de produzir.',
        'Se faltar informação essencial (tema, público, ângulo), perguntar antes de produzir.',
      ],
      [
        'Produzir carrosséis para Instagram (e redes equivalentes) que maximizem retenção slide a slide, conclusão do carrossel e ação final (salvar, compartilhar, comentar ou clicar). O foco é performance, não estética isolada: cada slide precisa justificar o próximo.',
        'Produzir carrosséis para Instagram (e redes equivalentes) que maximizem retenção slide a slide e conclusão do carrossel. O foco é performance, não estética isolada: cada slide precisa justificar o próximo. A peça não pede nada ao leitor.',
      ],
    ]

    const tipos = app.findRecordsByFilter('tipos_criativo', '', '', 0, 0)
    let comRegra = 0
    let jaTinha = 0
    let linhasTrocadas = 0

    for (let i = 0; i < tipos.length; i++) {
      const tipo = tipos[i]
      let skill = String(tipo.getString('skill') || '')
      if (skill === '') continue

      if (skill.indexOf(MARCA) >= 0) {
        jaTinha++
        continue
      }

      // 1) Troca as linhas que mandam CTA.
      for (let l = 0; l < LINHAS.length; l++) {
        const de = LINHAS[l][0]
        const para = LINHAS[l][1]
        if (skill.indexOf(de) >= 0) {
          skill = skill.split(de).join(para)
          linhasTrocadas++
        }
      }

      // 2) Insere o bloco logo DEPOIS do Objetivo, antes de qualquer outra
      //    regra: regra que vem depois de cinco incentivos ao CTA perde.
      const alvo = skill.indexOf('## Regra')
      if (alvo >= 0) {
        skill = skill.substring(0, alvo) + BLOCO + '\n\n' + skill.substring(alvo)
      } else {
        // Sem seção "## Regra": entra depois do Objetivo, ou no topo.
        const posObj = skill.indexOf('\n## ', skill.indexOf('## Objetivo') + 1)
        if (posObj >= 0) {
          skill = skill.substring(0, posObj) + '\n\n' + BLOCO + skill.substring(posObj)
        } else {
          skill = BLOCO + '\n\n' + skill
        }
      }

      tipo.set('skill', skill)
      app.save(tipo)
      comRegra++
    }

    console.log(
      'regra-oferta: ' +
        comRegra +
        ' skill(s) com a regra, ' +
        jaTinha +
        ' que ja tinham, ' +
        linhasTrocadas +
        ' linha(s) de CTA trocada(s)',
    )
  },
  (app) => {
    // Reversão: tira o bloco. As linhas de CTA reescritas NÃO voltam — o texto
    // antigo mandava oferecer, e restaurá-lo reintroduziria o defeito.
    const tipos = app.findRecordsByFilter('tipos_criativo', '', '', 0, 0)
    for (let i = 0; i < tipos.length; i++) {
      let skill = String(tipos[i].getString('skill') || '')
      const ini = skill.indexOf('## REGRA DE OFERTA')
      if (ini < 0) continue
      const fim = skill.indexOf('\n## ', ini + 5)
      skill =
        fim >= 0 ? skill.substring(0, ini) + skill.substring(fim + 1) : skill.substring(0, ini)
      tipos[i].set('skill', skill)
      app.save(tipos[i])
    }
  },
)
