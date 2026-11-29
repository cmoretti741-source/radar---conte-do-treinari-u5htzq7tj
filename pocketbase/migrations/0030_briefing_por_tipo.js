// Briefing passa a ser DO TIPO DE CRIATIVO, nao do carrossel.
//
// Antes: o briefing morava na variante num campo chamado "briefing_carrossel" e
// so o carrossel tinha montagem. Reel, estatico e artigo nao tinham nada.
//
// Agora: cada tipo de criativo carrega COMO ele e montado, e a variante guarda
// o briefing resultante num campo generico. Assim um tipo novo entra sem obra
// no codigo — so cadastro.
//
// Campos no tipo de criativo:
//  - papeis: a sequencia de pecas, na ordem. "capa,contexto,leitura,cta".
//    E o esqueleto da montagem, e e dado editavel.
//  - papeis_com_imagem: quais desses papeis levam cena gerada por IA.
//    Carrossel usa no maximo 3: sete imagens custam 7x e saem inconsistentes.
//  - saida: formato de entrega ("1080x1350", "1080x1920", "texto").
//  - instrucao_montagem: texto livre com a regra de montagem daquele tipo.
//
// Na variante: "briefing" (JSON) substitui "briefing_carrossel". O campo antigo
// fica no banco por compatibilidade e e migrado no 0032.
migrate(
  (app) => {
    const tipos = app.findCollectionByNameOrId('tipos_criativo')

    if (!tipos.fields.getByName('papeis')) {
      tipos.fields.add(new TextField({ name: 'papeis', max: 500 }))
    }
    if (!tipos.fields.getByName('papeis_com_imagem')) {
      tipos.fields.add(new TextField({ name: 'papeis_com_imagem', max: 300 }))
    }
    if (!tipos.fields.getByName('saida')) {
      tipos.fields.add(new TextField({ name: 'saida', max: 100 }))
    }
    if (!tipos.fields.getByName('instrucao_montagem')) {
      tipos.fields.add(new TextField({ name: 'instrucao_montagem', max: 20000 }))
    }
    app.save(tipos)

    const variantes = app.findCollectionByNameOrId('variantes')
    if (!variantes.fields.getByName('briefing')) {
      variantes.fields.add(new JSONField({ name: 'briefing', maxSize: 200000 }))
    }
    app.save(variantes)
  },
  (app) => {
    const variantes = app.findCollectionByNameOrId('variantes')
    if (variantes.fields.getByName('briefing')) {
      variantes.fields.removeByName('briefing')
      app.save(variantes)
    }
    const tipos = app.findCollectionByNameOrId('tipos_criativo')
    const nomes = ['papeis', 'papeis_com_imagem', 'saida', 'instrucao_montagem']
    for (let i = 0; i < nomes.length; i++) {
      if (tipos.fields.getByName(nomes[i])) tipos.fields.removeByName(nomes[i])
    }
    app.save(tipos)
  },
)
