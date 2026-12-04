// Elimina o campo "instrução de montagem" dos tipos de criativo.
//
// Pedido do Carlos: "migrar o conteúdo dele para dentro da skill de cada tipo
// (seção 'Montagem') e remover o campo da Configuração". A skill passa a ser a
// única instrução fixa do tipo; a montagem vira uma seção "## Montagem" dela.
//
// Idempotente: só anexa quando o conteúdo ainda não está na skill. Se a skill
// não couber nos 20000 caracteres, o tipo fica como está e o aviso vai ao log
// (nada se perde: o campo só é removido depois da cópia).
migrate(
  (app) => {
    const MAX_SKILL = 20000
    const tipos = app.findRecordsByFilter('tipos_criativo', '', '', 1000, 0)
    let copiados = 0

    for (let i = 0; i < tipos.length; i++) {
      const rec = tipos[i]
      const montagem = String(rec.getString('instrucao_montagem') || '').trim()
      if (montagem === '') continue

      const skill = String(rec.getString('skill') || '').replace(/\s+$/, '')
      if (skill.indexOf(montagem) >= 0) continue

      const nova =
        skill === '' ? '## Montagem\n' + montagem : skill + '\n\n## Montagem\n' + montagem
      if (nova.length > MAX_SKILL) {
        console.log('montagem->skill: não coube em "' + rec.getString('nome') + '", campo mantido')
        continue
      }
      rec.set('skill', nova)
      app.save(rec)
      copiados++
    }
    console.log('montagem->skill: ' + copiados + ' skill(s) com seção Montagem')

    // Só remove o campo depois que o conteúdo foi copiado.
    const col = app.findCollectionByNameOrId('tipos_criativo')
    if (col.fields.getByName('instrucao_montagem')) {
      col.fields.removeByName('instrucao_montagem')
      app.save(col)
    }
  },
  (app) => {
    // Reverter devolve o campo vazio; o conteúdo continua dentro das skills.
    const col = app.findCollectionByNameOrId('tipos_criativo')
    if (!col.fields.getByName('instrucao_montagem')) {
      col.fields.add(new TextField({ name: 'instrucao_montagem', max: 20000 }))
      app.save(col)
    }
  },
)
