// APAGA o campo `formatos_permitidos` de regras_engajamento.
//
// POR QUÊ (pedido do Carlos, 01/12): o campo virou duplicado. Ele existia como
// TEXTO solto ("artigo LinkedIn, carrossel, estatico") e era a única pista do
// que cada rede aceitava — mas texto não é vínculo: não casa com o nome real
// do tipo, não impede digitar errado, e o código nunca o leu. Quem manda agora
// é a tabela `rede_tipos` (migration 0053).
//
// Manter os dois seria pior que não ter nenhum: alguém edita o texto, nada
// muda no comportamento, e a tela passa a mentir.
//
// ANTES DE APAGAR os dados foram conferidos e batem com o vínculo:
//   instagram: reel, carrossel, estatico   -> Reels, carrossel, estatico
//   linkedin:  artigo LinkedIn, carrossel, estatico -> Artigo, carrossel, estatico
//   facebook:  estatico, carrossel, reel   -> estatico, carrossel, Reels
//   youtube:   video                       -> (nenhum tipo ligado)
migrate(
  (app) => {
    const regras = app.findCollectionByNameOrId('regras_engajamento')
    if (regras.fields.getByName('formatos_permitidos')) {
      regras.fields.removeByName('formatos_permitidos')
      app.save(regras)
    }
  },
  (app) => {
    // Reverter recria o campo vazio: o dado do texto original não volta, e é
    // justamente ele que não deve voltar a existir.
    const regras = app.findCollectionByNameOrId('regras_engajamento')
    if (!regras.fields.getByName('formatos_permitidos')) {
      regras.fields.add(new TextField({ name: 'formatos_permitidos', max: 2000 }))
      app.save(regras)
    }
  },
)
