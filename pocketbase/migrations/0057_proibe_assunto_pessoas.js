// FIM DO ASSUNTO "PESSOAS" (correção do Carlos, 01/12).
//
// O que estava errado: a regra de 02/12 dizia "Quando o assunto exigir, diga
// adequação do headcount ao volume de trabalho". Isso AUTORIZAVA a IA a falar
// do assunto — e ela passou a forçar o assunto para usar a expressão que
// tinha acabado de aprender. O carrossel de 01/12 saiu com
// "5 estratégias para reduzir custos SEM REDUZIR O HEADCOUNT AO VOLUME DE
// TRABALHO", numa notícia que não falava de pessoas.
//
// Palavra do Carlos: "Não tem nem que tocar no assunto!"
//
// A regra certa não é ensinar a dizer diferente, é PROIBIR O ASSUNTO. O
// assunto só existe quando a FONTE fala dele; sem isso, nada de pessoas,
// emprego, quadro, equipe ou custo com gente — nem para negar.
//
// A expressão "adequação do headcount ao volume de trabalho" continua válida,
// mas SÓ quando a fonte já trata de dimensionamento de equipe. Nunca como
// substituto automático de "demissão" (era isso que fabricava o assunto).
//
// Idempotente: se o texto novo já está lá, não faz nada.
migrate(
  (app) => {
    const NOVO = [
      '## Regra de linguagem — pessoas (obrigatória)',
      'ASSUSTO PROIBIDO. Não fale de pessoas, emprego, demissão, desligamento,',
      'corte de pessoal, corte de equipe, enxugamento de quadro, redução de time,',
      'reduzir a folha ou "cortar gastos com gente" — NEM PARA NEGAR.',
      'Dizer "reduzir custos sem reduzir o headcount" TAMBÉM é falar do assunto:',
      'põe a ideia de corte na cabeça de quem lê. Não faça.',
      '',
      'O assunto só entra quando a MATÉRIA já trata dele. Se a fonte fala de',
      'custos, eficiência, processo, turno ou produtividade, fale só disso. O',
      'tema do texto é o da fonte — não acrescente o que não está lá.',
      '',
      'Quando a fonte já tratar de dimensionamento de equipe, o enquadramento é',
      'capacidade e turno, nunca corte de gente. A expressão "adequação do',
      'headcount ao volume de trabalho" existe para esse caso e não é sinônimo',
      'de demissão: não a use como substituto automático, porque é exatamente',
      'isso que fabrica o assunto onde não havia.',
      '',
      'Teste antes de publicar: alguma frase deste texto fala de pessoas, time,',
      'quadro ou emprego? Se a resposta for sim e a matéria não falava disso,',
      'reescreva a frase em torno de processo, capacidade, turno ou custo.',
    ].join('\n')

    const MARCA = 'ASSUSTO PROIBIDO'
    const ANTIGO_INICIO = '## Regra de linguagem — pessoas (obrigatória)'
    const ANTIGO_FIM = '## Regra — não inventar ação do autor'

    const tipos = app.findRecordsByFilter('tipos_criativo', '', '', 0, 0)
    let trocados = 0
    let pulados = 0

    for (let i = 0; i < tipos.length; i++) {
      const tipo = tipos[i]
      const skill = String(tipo.getString('skill') || '')
      if (skill === '') {
        pulados++
        continue
      }
      if (skill.indexOf(MARCA) >= 0) {
        pulados++
        continue
      }

      const ini = skill.indexOf(ANTIGO_INICIO)
      if (ini < 0) {
        pulados++
        continue
      }
      const fim = skill.indexOf(ANTIGO_FIM, ini)
      if (fim < 0) {
        pulados++
        continue
      }

      const nova = skill.substring(0, ini) + NOVO + '\n\n' + skill.substring(fim)
      tipo.set('skill', nova)
      app.save(tipo)
      trocados++
    }

    console.log('regra-pessoas: ' + trocados + ' skill(s) trocada(s), ' + pulados + ' intacta(s)')

    // Mesma correção no campo de instrução de montagem, que também repete a
    // lista de palavras proibidas e podia reintroduzir o assunto no card.
    const montagens = app.findRecordsByFilter('tipos_criativo', '', '', 0, 0)
    let montagensTrocadas = 0
    for (let i = 0; i < montagens.length; i++) {
      const t = montagens[i]
      const im = String(t.getString('instrucao_montagem') || '')
      if (im === '' || im.indexOf(MARCA) >= 0) continue
      const ini2 = im.indexOf(ANTIGO_INICIO)
      if (ini2 < 0) continue
      const fim2 = im.indexOf(ANTIGO_FIM, ini2)
      if (fim2 < 0) continue
      t.set('instrucao_montagem', im.substring(0, ini2) + NOVO + '\n\n' + im.substring(fim2))
      app.save(t)
      montagensTrocadas++
    }
    if (montagensTrocadas > 0) {
      console.log('regra-pessoas: ' + montagensTrocadas + ' instrucao de montagem trocada')
    }
  },
  (app) => {
    // Reversão: devolve o texto antigo para as skills que têm a marca nova.
    const ANTIGO = [
      '## Regra de linguagem — pessoas (obrigatória)',
      'Nunca fale em demissão, desligamento, corte de pessoal, corte de equipe,',
      'enxugamento de quadro ou redução de time.',
      'Quando o assunto exigir, diga **adequação do headcount ao volume de trabalho**.',
      'Não é eufemismo decorativo: é o enquadramento correto. O time não é o problema',
      'a eliminar, é o recurso a dimensionar conforme a demanda real.',
      'Proibido também: "cortar gastos com gente", "reduzir a folha", "demitir para',
      'salvar a margem". Se a frase só funciona falando de mandar gente embora,',
      'reescreva o argumento em torno de capacidade, turno, processo ou produtividade.',
    ].join('\n')

    const NOVO_INICIO = '## Regra de linguagem — pessoas (obrigatória)'
    const FIM = '## Regra — não inventar ação do autor'
    const tipos = app.findRecordsByFilter('tipos_criativo', '', '', 0, 0)
    for (let i = 0; i < tipos.length; i++) {
      const skill = String(tipos[i].getString('skill') || '')
      if (skill.indexOf('ASSUSTO PROIBIDO') < 0) continue
      const ini = skill.indexOf(NOVO_INICIO)
      const fim = skill.indexOf(FIM, ini)
      if (ini < 0 || fim < 0) continue
      tipos[i].set('skill', skill.substring(0, ini) + ANTIGO + '\n\n' + skill.substring(fim))
      app.save(tipos[i])
    }
  },
)
