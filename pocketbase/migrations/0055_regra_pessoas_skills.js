// REGRA DE LINGUAGEM SOBRE PESSOAS — vale para TODAS as skills de criativo.
//
// Pedido do Carlos (02/12), palavra dele:
//   "Não fale sobre demissão de pessoas. quando necessário, fale em adequação
//    do headcount ao volume de trabalho"
//
// Por que entra no TOPO de cada skill: skill é lida de cima para baixo pela IA,
// e regra no fim compete com o resto do roteiro. Esta é regra de imagem da
// marca — errar aqui custa reputação com o público dele, que é dono de
// operação e lê "corte de gente" como ameaça ao próprio time.
//
// Por que também vai para o CÓDIGO (motor_disparar.js): instrução em prosa
// vaza. Já aconteceu em 30/11 com invenção, e o texto continuou saindo com
// "cortar pessoal" em 02/12 mesmo com a skill no ar.
//
// A migração é IDEMPOTENTE: se a regra já estiver na skill, não duplica.
migrate(
  (app) => {
    const REGRA = [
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

    const MARCA = '## Regra de linguagem — pessoas'

    const tipos = app.findRecordsByFilter('tipos_criativo', '', 'nome', 0, 0)
    for (let i = 0; i < tipos.length; i++) {
      const atual = String(tipos[i].getString('skill') || '')
      if (atual === '') continue
      // Já tem? não duplica.
      if (atual.indexOf(MARCA) >= 0) continue

      const linhas = atual.split('\n')
      let posicao = -1

      // Preferência 1: logo depois do bloco "## Objetivo" (2 a 4 linhas).
      for (let l = 0; l < linhas.length; l++) {
        if (/^##\s*Objetivo/i.test(linhas[l])) {
          let fim = l + 1
          // Consome o texto do objetivo até a próxima linha "## ".
          while (fim < linhas.length && !/^##\s/.test(linhas[fim])) fim++
          posicao = fim
          break
        }
      }
      // Preferência 2: depois do título H1.
      if (posicao < 0) {
        for (let l = 0; l < linhas.length; l++) {
          if (/^#\s/.test(linhas[l])) {
            posicao = l + 1
            break
          }
        }
      }
      // Preferência 3: no começo.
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
    // Reverter remove a seção das skills.
    const tipos = app.findRecordsByFilter('tipos_criativo', '', 'nome', 0, 0)
    for (let i = 0; i < tipos.length; i++) {
      const atual = String(tipos[i].getString('skill') || '')
      if (atual.indexOf('## Regra de linguagem — pessoas') < 0) continue
      const linhas = atual.split('\n')
      const saida = []
      let pulando = false
      for (let l = 0; l < linhas.length; l++) {
        if (/^##\s*Regra de linguagem — pessoas/.test(linhas[l])) {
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
