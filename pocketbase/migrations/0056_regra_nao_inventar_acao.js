// REGRA: NÃO INVENTAR AÇÃO QUE O CARLOS JÁ TOMOU.
//
// Pedido dele (02/12), palavra: "Não inventar alguma ação que eu já tenha
// tomado. Coisas do tipo: 'Uma vez eu fiz'; 'um erro que cometi'".
//
// É a mesma família da confissão inventada que já vinha aparecendo — "Eu já
// cortei equipes achando que era a solução", "Errei ao considerar ajustes
// imediatos". O texto ganha credibilidade fingindo experiência que não
// aconteceu, e o Carlos assina embaixo. Isso é risco de reputação, não estilo.
//
// Vai nas SKILLS (para a IA não escrever) e no CÓDIGO (porque prosa vaza — foi
// o que aconteceu em 30/11 e de novo em 02/12).
migrate(
  (app) => {
    const REGRA = [
      '## Regra — não inventar ação do autor (obrigatória)',
      'Nunca atribua ao autor uma ação, escolha ou erro que ele não relatou.',
      'Proibido: "uma vez eu fiz", "eu já cortei", "um erro que cometi",',
      '"quando eu tentei", "na minha empresa fizemos", "certa vez percebi".',
      'A primeira pessoa serve para OPINIÃO e LEITURA declarada ("na minha leitura",',
      '"eu defenderia"), nunca para experiência vivida, decisão tomada ou erro',
      'cometido. Se a frase precisa de um caso pessoal para funcionar, tire a',
      'primeira pessoa e escreva o mecanismo: o que acontece, por que acontece,',
      'o que medir. Resultado de cliente só entra com caso real e autorizado.',
    ].join('\n')

    const MARCA = '## Regra — não inventar ação do autor'

    const tipos = app.findRecordsByFilter('tipos_criativo', '', 'nome', 0, 0)
    for (let i = 0; i < tipos.length; i++) {
      const atual = String(tipos[i].getString('skill') || '')
      if (atual === '') continue
      if (atual.indexOf(MARCA) >= 0) continue

      const linhas = atual.split('\n')
      let posicao = -1

      // Logo DEPOIS da regra de pessoas, para as duas ficarem juntas e no topo.
      for (let l = 0; l < linhas.length; l++) {
        if (/^##\s*Regra de linguagem — pessoas/.test(linhas[l])) {
          let fim = l + 1
          while (fim < linhas.length && !/^##\s/.test(linhas[fim])) fim++
          posicao = fim
          break
        }
      }
      if (posicao < 0) {
        for (let l = 0; l < linhas.length; l++) {
          if (/^##\s*Objetivo/i.test(linhas[l])) {
            let fim = l + 1
            while (fim < linhas.length && !/^##\s/.test(linhas[fim])) fim++
            posicao = fim
            break
          }
        }
      }
      if (posicao < 0) {
        for (let l = 0; l < linhas.length; l++) {
          if (/^#\s/.test(linhas[l])) {
            posicao = l + 1
            break
          }
        }
      }
      if (posicao < 0) posicao = 0

      const novas = linhas.slice(0, posicao)
      novas.push('')
      novas.push(REGRA)
      novas.push('')
      for (let r = posicao; r < linhas.length; r++) novas.push(linhas[r])

      tipos[i].set(
        'skill',
        novas
          .join('\n')
          .replace(/\n{3,}/g, '\n\n')
          .trim(),
      )
      app.save(tipos[i])
    }
  },
  (app) => {
    const tipos = app.findRecordsByFilter('tipos_criativo', '', 'nome', 0, 0)
    for (let i = 0; i < tipos.length; i++) {
      const atual = String(tipos[i].getString('skill') || '')
      if (atual.indexOf('## Regra — não inventar ação do autor') < 0) continue
      const linhas = atual.split('\n')
      const saida = []
      let pulando = false
      for (let l = 0; l < linhas.length; l++) {
        if (/^##\s*Regra — não inventar ação do autor/.test(linhas[l])) {
          pulando = true
          continue
        }
        if (pulando && /^##\s/.test(linhas[l])) pulando = false
        if (!pulando) saida.push(linhas[l])
      }
      tipos[i].set(
        'skill',
        saida
          .join('\n')
          .replace(/\n{3,}/g, '\n\n')
          .trim(),
      )
      app.save(tipos[i])
    }
  },
)
