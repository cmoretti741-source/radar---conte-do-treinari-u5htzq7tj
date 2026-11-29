// Montagem e skill dos tipos de criativo.
//
// Cada tipo passa a saber COMO e montado (papeis, quais levam imagem, saida) e
// COMO e escrito (skill). Sem skill, o hook de aprovacao bloqueia — entao os
// dois tipos que estavam vazios (Reels e Estatico) recebem a deles aqui.
//
// Regras que valem para todos, e que vieram do agente Conteudo (28/11):
//  - Texto nunca e gerado pela IA de imagem; entra na diagramacao.
//  - Cena e objeto concreto, nunca conceito ou metafora.
//  - Capa anuncia RESULTADO, nao assunto.
//  - Rosto de pessoa nunca e gerado por IA.
//
// Idempotente: so grava o que estiver vazio, para nao sobrescrever o que o
// Carlos ja tiver editado na Configuracao.
migrate(
  (app) => {
    let cliente
    try {
      cliente = app.findFirstRecordByData('clientes', 'nome', 'Treinari')
    } catch (_) {
      return
    }
    if (!cliente) return

    const SKILL_REEL =
      '# Skill: Reel de retenção\n\n' +
      '## Objetivo\n' +
      'Prender o dono de indústria nos três primeiros segundos e fazer ele assistir até o fim, num tema de custo operacional.\n\n' +
      '## Estrutura (4 a 6 blocos)\n' +
      '1. GANCHO (0-3s): uma afirmação que só quem está no chão de fábrica diria. Nunca "você sabia que". Nunca apresentação.\n' +
      '2. PROBLEMA (3-10s): o que a operação gasta sem perceber, com um objeto concreto.\n' +
      '3. VIRADA (10-25s): o que muda quando se mede. Uma ideia só.\n' +
      '4. FECHAMENTO (25-35s): a frase que ele repete na reunião de segunda.\n\n' +
      '## Fala\n' +
      'Frase curta. Uma ideia por respiração. Português falado, sem palavra de consultor.\n' +
      'Nada de número que não venha de caso medido.\n\n' +
      '## Tela\n' +
      'Uma frase de até 8 palavras por bloco, nunca o texto inteiro da fala.\n' +
      'O que aparece na tela não repete o que ele está dizendo — completa.\n\n' +
      '## Proibido\n' +
      'Cortina de fumaça, drone de fábrica genérica, música épica, "transforme sua gestão".\n' +
      'Prometer resultado sem medição.'

    const SKILL_ESTATICO =
      '# Skill: Estático de impacto\n\n' +
      '## Objetivo\n' +
      'Uma imagem e uma frase. Parar o dedo no meio do feed.\n\n' +
      '## Estrutura (1 peça)\n' +
      '- Frase principal: até 8 palavras, um número ou uma virada de expectativa.\n' +
      '- Assinatura: perfil ou marca, discreta.\n' +
      '- Cena: um objeto concreto que sustente a frase. Nunca metáfora.\n\n' +
      '## Regras\n' +
      'A frase precisa fazer sentido sozinha, sem o post.\n' +
      'Se a frase servisse a qualquer outro consultor do tema, está reprovada.\n' +
      'Um número só entra se for medido. Sem número inventado.\n\n' +
      '## Proibido\n' +
      'Texto escrito pela IA de imagem.\n' +
      'Rosto gerado por IA.\n' +
      'Frases de efeito vazias ("menos é mais", "foco no essencial").'

    const SKILL_ARTIGO =
      '# Skill: Artigo viral no LinkedIn\n\n' +
      '## Objetivo\n' +
      'Produzir artigo longo com autoridade, salvamentos e comentários — sem clickbait.\n\n' +
      '## Estrutura (6 a 8 blocos)\n' +
      '1. TÍTULO: afirmação específica, não pergunta genérica.\n' +
      '2. SUBTÍTULO: o que o leitor leva embora.\n' +
      '3. CONTEXTO: o fato, com a fonte.\n' +
      '4. LEITURA: a interpretação de quem opera, não de quem comenta.\n' +
      '5. MECANISMO: como o custo aparece na prática.\n' +
      '6. CONTRAPONTO: a objeção mais provável, tratada de frente.\n' +
      '7. FECHO: uma frase que fica.\n\n' +
      '## Regras\n' +
      'Uma ideia por parágrafo. Parágrafo de 2 a 3 linhas.\n' +
      'Nenhum número que não esteja na fonte.\n' +
      'Nunca citar o texto da matéria: o fato é dado, a redação é nossa.\n\n' +
      '## Proibido\n' +
      'Jargão de consultoria, "sinergia", "disrupção".\n' +
      'Promessa de resultado sem medição.'

    const SKILL_CARROSSEL =
      '# Skill: Carrosséis de Alta Retenção\n\n' +
      '## Objetivo\n' +
      'Produzir carrossel que maximiza retenção lâmina a lâmina, conclusão e ação final.\n\n' +
      '## Estrutura (7 a 8 lâminas, 1080x1350)\n' +
      '1. CAPA: o resultado, não o assunto. Até 8 palavras.\n' +
      '2. CONTEXTO: o fato, com a fonte.\n' +
      '3-5. DESENVOLVIMENTO: uma ideia por lâmina, até 25 palavras.\n' +
      '6. PROVA: o antes e o depois, com número medido.\n' +
      '7. CTA: WhatsApp com texto pré-preenchido. Nunca "link na bio".\n\n' +
      '## Regras\n' +
      'Uma ideia por lâmina. Se precisa de "e" ou "mas", são duas.\n' +
      '1 a 3 imagens no total; o resto é tipográfico.\n' +
      'Cena é objeto concreto, com lugar e luz.\n\n' +
      '## Proibido\n' +
      'Texto escrito pela IA de imagem.\n' +
      'Capa que anuncia o assunto em vez do resultado.\n' +
      'Número que não esteja na fonte.'

    const SKILL_FILME =
      '# Skill: Filme 3s + carrossel\n\n' +
      '## Objetivo\n' +
      'Abrir alcance com um vídeo curtíssimo e levar ao carrossel completo.\n\n' +
      '## Estrutura\n' +
      'Bloco 1 — FILME (3s): um movimento de câmera sobre um objeto concreto. Sem fala, sem texto.\n' +
      'Blocos 2 a 8 — as lâminas do carrossel, na mesma ordem.\n\n' +
      '## Regras\n' +
      'O filme só funciona se a primeira imagem do carrossel for o mesmo objeto.\n' +
      'Sem música épica, sem transição chamativa.\n\n' +
      '## Proibido\n' +
      'Pessoa gerada por IA, texto na imagem, drone de fábrica genérica.'

    const SKILL_OUTDOOR =
      '# Skill: Outdoor com voz\n\n' +
      '## Objetivo\n' +
      'Uma frase que se lê em 3 segundos e uma narração de 15s.\n\n' +
      '## Estrutura (1 peça + narração)\n' +
      '- Frase: até 8 palavras, um número ou uma virada.\n' +
      '- Narração: 15 segundos, no máximo 40 palavras, voz de quem opera.\n' +
      '- Cena: um objeto concreto em plano amplo.\n\n' +
      '## Regras\n' +
      'Se a frase precisa de contexto para fazer sentido, está errada.\n' +
      'A narração começa pelo resultado, não pela apresentação.\n\n' +
      '## Proibido\n' +
      'Mencionar a Treinari antes dos 10 segundos.\n' +
      'Número inventado.'

    const REGRAS_MONTAGEM =
      '\n\n## Regras de montagem que valem sempre\n' +
      '- A IA de imagem gera SÓ a cena. O texto entra na diagramação.\n' +
      '- Cena é objeto concreto + lugar + luz + enquadramento. Conceito não gera imagem.\n' +
      '- Rosto de pessoa nunca é gerado por IA: Carlos é foto real.\n' +
      '- Capa que anunciasse o assunto em vez do resultado está reprovada.\n' +
      '- Nenhum número que não esteja na fonte.'

    const tipos = [
      {
        nome: 'carrossel',
        papeis: 'capa,contexto,leitura,consequencia,virada,assinatura,cta',
        papeis_com_imagem: 'capa,contexto,consequencia',
        saida: '1080x1350',
        skill: SKILL_CARROSSEL + REGRAS_MONTAGEM,
        instrucao_montagem:
          'Carrossel de 4:5, 7 lâminas por padrão. Capa leva o resultado; as lâminas 3 e 5 são tipográficas porque opinião não precisa de imagem. Até 3 imagens no total.',
      },
      {
        nome: 'Reels',
        papeis: 'gancho,problema,virada,fechamento',
        papeis_com_imagem: 'gancho,problema',
        saida: '1080x1920',
        skill: SKILL_REEL + REGRAS_MONTAGEM,
        instrucao_montagem:
          'Reel vertical de 25 a 35 segundos. Cada bloco tem FALA (o que ele diz) e TELA (até 8 palavras). Gancho nos 3 primeiros segundos. Máximo 2 cenas de imagem; o resto é texto em tela.',
      },
      {
        nome: 'estatico',
        papeis: 'capa',
        papeis_com_imagem: 'capa',
        saida: '1080x1350',
        skill: SKILL_ESTATICO + REGRAS_MONTAGEM,
        instrucao_montagem:
          'Uma peça só: imagem e uma frase de até 8 palavras. Sem lâminas, sem sequência. A frase precisa funcionar sozinha no feed.',
      },
      {
        nome: 'Artigo',
        papeis: 'titulo,subtitulo,contexto,leitura,mecanismo,contraponto,fecho',
        papeis_com_imagem: '',
        saida: 'texto',
        skill: SKILL_ARTIGO + REGRAS_MONTAGEM,
        instrucao_montagem:
          'Artigo de LinkedIn: 6 a 8 blocos de texto, sem imagem obrigatória. Cada bloco tem função (título, contexto, leitura, mecanismo, contraponto, fecho) e o texto do parágrafo.',
      },
      {
        nome: 'filme 3s + carrossel',
        papeis: 'filme,capa,contexto,leitura,consequencia,virada,assinatura,cta',
        papeis_com_imagem: 'filme,capa,consequencia',
        saida: '1080x1350',
        skill: SKILL_FILME + REGRAS_MONTAGEM,
        instrucao_montagem:
          'Um bloco de vídeo de 3 segundos abrindo, seguido das 7 lâminas do carrossel. O primeiro frame do filme é a mesma cena da capa.',
      },
      {
        nome: 'outdoor com voz',
        papeis: 'frase,narracao',
        papeis_com_imagem: 'frase',
        saida: '1920x1080',
        skill: SKILL_OUTDOOR + REGRAS_MONTAGEM,
        instrucao_montagem:
          'Duas peças: a frase do outdoor (até 8 palavras) e a narração de 15 segundos (até 40 palavras). Uma cena em plano amplo.',
      },
    ]

    for (let i = 0; i < tipos.length; i++) {
      const t = tipos[i]
      let rec
      try {
        rec = app.findFirstRecordByData('tipos_criativo', 'nome', t.nome)
      } catch (_) {
        continue
      }
      // Nome do registro pode diferir em caixa; confere o cliente.
      if (rec.getString('cliente') !== cliente.id) continue

      if (!String(rec.getString('papeis') || '').trim()) rec.set('papeis', t.papeis)
      if (!String(rec.getString('papeis_com_imagem') || '').trim() && t.papeis_com_imagem)
        rec.set('papeis_com_imagem', t.papeis_com_imagem)
      if (!String(rec.getString('saida') || '').trim()) rec.set('saida', t.saida)
      if (!String(rec.getString('skill') || '').trim()) rec.set('skill', t.skill)
      if (!String(rec.getString('instrucao_montagem') || '').trim())
        rec.set('instrucao_montagem', t.instrucao_montagem)

      // Os dois tipos inativos por decisao (filme e outdoor) continuam
      // inativos: montagem pronta, sem ligar.
      app.save(rec)
    }
  },
  (app) => {
    // Dado de configuracao: reverter nao apaga o que o usuario escreveu.
  },
)
