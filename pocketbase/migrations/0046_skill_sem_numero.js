// Corrige a regra do CTA nas SKILLS dos tipos de criativo.
//
// O Carlos (30/11) vetou numero de WhatsApp na imagem: "nao coloque
// wa.me/5511939037460 em nenhum slide". A chamada e texto; o contato vive
// fora da peca (legenda, bio, comentario).
//
// A skill e dado editavel: esta migration troca a linha antiga pela nova sem
// reescrever o resto do texto que o Carlos tenha ajustado.
migrate(
  (app) => {
    const ANTIGO_1 = 'WhatsApp com texto pré-preenchido. Nunca "link na bio".'
    const ANTIGO_2 = 'CTA leva a wa.me/5511939037460 com texto pre-preenchido. Nunca "link na bio".'
    const ANTIGO_3 = 'wa.me/5511939037460'

    const NOVO =
      'CTA é chamada em TEXTO. PROIBIDO número de telefone, link, wa.me ou @ na imagem: ' +
      'o contato vive na legenda, na bio ou no comentário — nunca na peça.'

    const tipos = app.findRecordsByFilter('tipos_criativo', '', '', 500, 0)
    let alterados = 0

    for (let i = 0; i < tipos.length; i++) {
      const rec = tipos[i]
      let skill = String(rec.getString('skill') || '')
      if (skill === '') continue

      const antes = skill
      if (skill.indexOf(ANTIGO_1) >= 0) skill = skill.split(ANTIGO_1).join(NOVO)
      if (skill.indexOf(ANTIGO_2) >= 0) skill = skill.split(ANTIGO_2).join(NOVO)
      // Qualquer outro lugar onde o numero apareça cru.
      if (skill.indexOf(ANTIGO_3) >= 0) {
        skill = skill.split(ANTIGO_3).join('(sem número na imagem)')
      }

      // Acrescenta a proibicao como regra de montagem, uma vez so.
      if (skill.indexOf('PROIBIDO número de telefone') < 0) {
        skill +=
          '\n\n## Proibido na imagem\n' +
          '- Número de telefone, link, wa.me, arroba ou QR code.\n' +
          '- O contato vai na legenda, na bio ou no comentário, nunca na peça.\n'
      }

      if (skill !== antes) {
        rec.set('skill', skill)
        app.save(rec)
        alterados++
      }
    }

    // Montagem: mesma regra no texto que descreve como a peca e feita.
    const tipos2 = app.findRecordsByFilter('tipos_criativo', '', '', 500, 0)
    for (let i = 0; i < tipos2.length; i++) {
      const rec = tipos2[i]
      let m = String(rec.getString('instrucao_montagem') || '')
      if (m === '') continue
      const antes = m
      if (m.indexOf(ANTIGO_3) >= 0) m = m.split(ANTIGO_3).join('a chamada em texto')
      if (m !== antes) {
        rec.set('instrucao_montagem', m)
        app.save(rec)
      }
    }

    console.log('skills ajustadas: ' + alterados)
  },
  (app) => {
    // Dado de configuracao: reverter nao apaga o que o usuario escreveu.
  },
)
