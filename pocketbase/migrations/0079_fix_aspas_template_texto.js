// CORREÇÃO DE ASPAS DO TEMPLATE DE TEXTO — continuação da 0078 (rodada 09/12).
//
// A 0078 semeou template_texto com o texto da lâmina ENTRE ASPAS:
//   'Render the exact Portuguese text "{texto}" in ...'
// mas os três caminhos de geração envolvem o texto em aspas ANTES de
// preencher o placeholder (aspasTextoLamina / texto já citado no hook). Isso
// produzia aspas duplas no prompt final: text ""texto da lâmina"".
//
// O formato ÚNICO agora é: o template NÃO tem aspas; o código (aspasTextoLamina)
// é quem envolve o texto em aspas duplas ao preencher {texto}.
//
// Idempotente: corrige o registro que a 0078 já semeou (aplicada em preview);
// em banco sem registro, nada a fazer.
migrate(
  (app) => {
    let col = null
    try {
      col = app.findCollectionByNameOrId('config_geracao_imagem')
    } catch (_) {
      return // coleção nem existe — 0078 cuida da seed
    }
    const registros = app.findRecordsByFilter(col.id, '', '', 500, 0)
    for (let i = 0; i < registros.length; i++) {
      const rec = registros[i]
      const atual = String(rec.getString('template_texto') || '')
      const corrigido = atual.split('text "{texto}"').join('text {texto}')
      if (corrigido !== atual) {
        rec.set('template_texto', corrigido)
        app.save(rec)
        console.log('0079: template_texto sem aspas duplicadas — registro ' + rec.id)
      }
    }
  },
  (app) => {
    // DOWN: não restaura as aspas — o formato único passa a ser sem aspas.
  },
)
