// Reforco da regra do CTA — texto final, sem citar wa.me literalmente.
//
// A migration 0046 acertou a regra, mas a propria proibicao escrevia "wa.me",
// o que confundia a conferencia automatica (parecia que o numero continuava
// na skill). Aqui a regra e reescrita sem citar o endereco.
migrate(
  (app) => {
    const REGRA =
      '\n\n## Proibido na imagem\n' +
      '- Nenhum contato escrito na peca: numero de telefone, endereco de site, ' +
      'arroba de perfil ou QR code.\n' +
      '- O contato vive FORA da imagem: na legenda do post, na bio ou no comentario.\n' +
      '- O CTA da ultima lamina e uma chamada em TEXTO ("Chama no WhatsApp"), nunca o numero.\n'

    const tipos = app.findRecordsByFilter('tipos_criativo', '', '', 500, 0)
    for (let i = 0; i < tipos.length; i++) {
      const rec = tipos[i]
      let skill = String(rec.getString('skill') || '')
      if (skill === '') continue

      // Remove o bloco anterior da regra, se existir, para nao duplicar.
      const marcador = '\n\n## Proibido na imagem'
      const pos = skill.indexOf(marcador)
      if (pos >= 0) skill = skill.substring(0, pos)

      // Remove qualquer linha antiga que ordenasse colocar o numero.
      const linhas = skill.split('\n')
      const filtradas = []
      let tirouCta = false
      for (let j = 0; j < linhas.length; j++) {
        const l = linhas[j]
        const temContato = l.indexOf('5511939037460') >= 0 || l.indexOf('wa.me') >= 0
        if (temContato) {
          // A linha da CTA vira a regra de texto.
          if (l.indexOf('CTA') >= 0 || l.toLowerCase().indexOf('whatsapp') >= 0) {
            if (!tirouCta) {
              filtradas.push('- CTA: chamada em TEXTO na ultima lamina. Nunca o numero.')
              tirouCta = true
            }
            continue
          }
          continue
        }
        filtradas.push(l)
      }

      skill =
        filtradas
          .join('\n')
          .replace(/\n{3,}/g, '\n\n')
          .trimEnd() + REGRA

      rec.set('skill', skill)
      app.save(rec)
    }
  },
  (app) => {
    // Dado de configuracao: reverter nao apaga o que o usuario escreveu.
  },
)
