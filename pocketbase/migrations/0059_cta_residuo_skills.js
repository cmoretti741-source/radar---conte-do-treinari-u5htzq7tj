// TIRA O RESÍDUO DE CTA DAS SKILLS (correção do Carlos, 01/12).
//
// O Carlos viu que a regra nova ainda deixava a ideia de CTA no texto:
// "Se houver chamada pedida pelo Carlos, ela é em TEXTO ('Chama no WhatsApp')"
// e "O contato vive FORA da imagem: na legenda do post, na bio ou no
// comentario".
//
// A primeira migration (0058) reescreveu as linhas que MANDAVAM CTA, mas
// manteve essas duas — e elas ensinam a IA a considerar CTA, que é
// exatamente o que ele proibiu. Enquanto o modelo for texto, o modelo lê.
//
// O filtro do motor apaga "Chama no WhatsApp" e "Salve este post" do texto
// gerado (provado em 6 casos), mas depender só dele é frágil: uma variação
// nova passa. A instrução tem que dizer a mesma coisa que o filtro.
//
// Idempotente.
migrate(
  (app) => {
    const TROCAS = [
      [
        '- A última lâmina fecha a ideia. Se houver chamada pedida pelo Carlos, ela é em TEXTO, nunca o número.',
        '- A última lâmina fecha a ideia. Nenhuma chamada ao leitor: nada de "chama no WhatsApp", "salve", "compartilhe" ou "comente".',
      ],
      [
        '- O contato vive FORA da imagem: na legenda do post, na bio ou no comentario.',
        '- Nenhum contato em lugar nenhum: nem na imagem, nem na legenda. A bio do perfil é configurada uma vez, fora da peça.',
      ],
      [
        '- Nenhum contato escrito na peca: numero de telefone, endereco de site, arroba de perfil ou QR code.',
        '- Proibido na imagem E na legenda: telefone, site, arroba, QR code, "chama no WhatsApp", "salve", "compartilhe".',
      ],
      [
        '- Slide final: fecha a ideia com a conclusão que o leitor pode usar. Sem oferta e sem chamada, salvo pedido explícito.',
        '- Slide final: fecha a ideia com a conclusão que o leitor pode usar. Sem oferta e sem chamada.',
      ],
      [
        '- Finalizar com pergunta para gerar comentário.',
        '- Finalizar com a conclusão do argumento, não com pergunta.',
      ],
      [
        '- Terminar com pergunta que gera comentário.',
        '- Terminar com a conclusão do argumento, não com pergunta.',
      ],
      [
        '9. A legenda complementa em vez de repetir?',
        '9. A legenda complementa em vez de repetir, e não pede ação?',
      ],
      [
        '10. A legenda complementa em vez de repetir?',
        '10. A legenda complementa em vez de repetir, e não pede ação?',
      ],
    ]

    // Linhas que só existem para falar de CTA: saem inteiras.
    const REMOVER = ['- CTA mecânico', '- Slide penúltimo: síntese ou checklist consolidado']

    const tipos = app.findRecordsByFilter('tipos_criativo', '', '', 0, 0)
    let trocas = 0
    let removidas = 0
    let tiposAlterados = 0

    for (let i = 0; i < tipos.length; i++) {
      const tipo = tipos[i]
      let skill = String(tipo.getString('skill') || '')
      if (skill === '') continue
      const antes = skill

      for (let t = 0; t < TROCAS.length; t++) {
        const de = TROCAS[t][0]
        if (skill.indexOf(de) >= 0) {
          skill = skill.split(de).join(TROCAS[t][1])
          trocas++
        }
      }

      const linhas = skill.split('\n')
      const ficam = []
      for (let l = 0; l < linhas.length; l++) {
        let remover = false
        for (let r = 0; r < REMOVER.length; r++) {
          if (linhas[l].indexOf(REMOVER[r]) === 0) remover = true
        }
        if (remover) {
          removidas++
          continue
        }
        ficam.push(linhas[l])
      }
      skill = ficam.join('\n')

      if (skill !== antes) {
        tipo.set('skill', skill)
        app.save(tipo)
        tiposAlterados++
      }
    }

    console.log(
      'cta-residuo: ' +
        tiposAlterados +
        ' skill(s) alterada(s), ' +
        trocas +
        ' linha(s) trocada(s), ' +
        removidas +
        ' removida(s)',
    )
  },
  (app) => {
    // Sem reversão automática: o texto anterior mandava a IA considerar CTA,
    // que é o defeito. Reverter reintroduziria o problema.
    console.log('cta-residuo: sem reversao (o texto antigo mandava oferecer)')
  },
)
