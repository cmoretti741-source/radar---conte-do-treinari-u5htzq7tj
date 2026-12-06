// BACKFILL do default do Carlos (09/12, v0.0.365): TODA lâmina de briefing
// nasce com gera_imagem=true — inclusive a tipográfica — exceto narração/fala
// (áudio) e artigo (texto corrido, cujo produto é o próprio texto).
//
// Briefings gravados ANTES dessa mudança não têm a flag na lâmina, e o fallback
// antigo contava "tipografico: ..." como gera_imagem=false. Esta migração
// percorre as variantes com briefing gravado, marca a flag em cada lâmina que
// falta e regrava o total (imagens_a_gerar) pela mesma regra.
//
// Regra do projeto: idempotente e no-op em banco vazio/cópia nova — seleciona
// por condição, não mexe em briefing que já tem a flag em todas as lâminas.
// Espelho de geraImagemLaminaDe em pocketbase/hooks/briefing_gerar.js.
migrate(
  (app) => {
    let variantes
    try {
      variantes = app.findRecordsByFilter(
        'variantes',
        "briefing != '' && formato != 'artigo'",
        '',
        0,
        0,
      )
    } catch (err) {
      console.log(
        'backfill gera_imagem: colecao/estrutura indisponivel, nada a fazer: ' + String(err),
      )
      return
    }

    let tocadas = 0
    let laminasMarcadas = 0

    for (let v = 0; v < variantes.length; v++) {
      const variante = variantes[v]
      let briefing
      try {
        briefing = JSON.parse(variante.getString('briefing') || 'null')
      } catch (err) {
        console.log('[backfill gera_imagem] briefing ilegivel na variante ' + variante.id)
        continue
      }
      if (!briefing || typeof briefing !== 'object') continue
      const laminas = briefing.laminas
      if (!Array.isArray(laminas) || laminas.length === 0) continue

      let mudou = false
      for (let i = 0; i < laminas.length; i++) {
        const lamina = laminas[i]
        if (!lamina || typeof lamina !== 'object') continue

        // Flag já gravada manda (o Carlos pode ter desligado a lâmina na edição).
        if (typeof lamina.gera_imagem === 'boolean') continue

        const papel = String(lamina.papel || lamina.nome || '')
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '')
        if (papel === 'narracao' || papel === 'fala') continue

        const texto = String(lamina.texto || '')
        const imagem = String(lamina.imagem || '')
        if (texto === '' && imagem === '') continue

        // Lâminas com conteúdo (tipográfica incluída) passam a gerar imagem.
        lamina.gera_imagem = true
        laminasMarcadas++
        mudou = true
      }

      if (mudou) {
        briefing.laminas = laminas
        briefing.imagens_a_gerar = laminas.filter(function (l) {
          return l && l.gera_imagem === true
        }).length
        variante.set('briefing', briefing)
        app.save(variante)
        tocadas++
      }
    }

    console.log(
      'backfill gera_imagem: ' +
        String(tocadas) +
        ' variantes, ' +
        String(laminasMarcadas) +
        ' lâminas marcadas',
    )
  },
  (app) => {
    // DOWN: sem reversão de dados — a flag nova coincide com o default atual;
    // regenerar o briefing devolve o estado anterior.
  },
)
