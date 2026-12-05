// M2d — FECHA A COLEÇÃO QUE FICOU DE FORA DA M2 (apontada pelo Carlos, 05/12).
//
// O QUE ESTAVA ERRADO
//   `rede_tipos` (a grade que diz qual tipo de criativo cada rede aceita) TEM o
//   campo `cliente`, mas ficou com a regra antiga: só "estar logado". Na lista
//   da M2 eu tratei as coleções com cliente e esqueci esta. Efeito: um usuário
//   de um cliente veria — e poderia alterar — a grade do outro.
//
//   Não é escolha de arquitetura, é omissão. `termos`, `tipos_criativo` (onde
//   mora a skill), `marcas`, `regras_texto` já estavam certos.
//
// A REGRA
//   `@request.auth.id != '' && cliente.usuarios.id ?= @request.auth.id`
//   O operador `.id ?=` é o que funciona em relação múltipla neste PocketBase —
//   medido em 05/12 (usuarios ?= devolve 0 silenciosamente).
//
// O QUE CONTINUA GLOBAL, DE PROPÓSITO E À ESPERA DE DECISÃO DO CARLOS
//   acoes_midia, provedores, provedor_acao, motivos_descarte,
//   regras_engajamento, extracoes_* (Fase 1). São catálogo de produto ou de
//   outro pipeline; nenhum tem campo de cliente.
migrate(
  (app) => {
    const REGRA = "@request.auth.id != '' && cliente.usuarios.id ?= @request.auth.id"
    const c = app.findCollectionByNameOrId('rede_tipos')
    c.listRule = REGRA
    c.viewRule = REGRA
    c.updateRule = REGRA
    c.deleteRule = REGRA
    // criação: mesma limitação já declarada na M2 (o PocketBase não carrega a
    // relação encadeada na criação). Fica "estar logado" e vira pendência M2b.
    c.createRule = "@request.auth.id != ''"
    app.save(c)
    console.log('m2d: rede_tipos agora isolada por cliente')
  },
  (app) => {
    const c = app.findCollectionByNameOrId('rede_tipos')
    c.listRule = "@request.auth.id != ''"
    c.viewRule = "@request.auth.id != ''"
    c.createRule = "@request.auth.id != ''"
    c.updateRule = "@request.auth.id != ''"
    c.deleteRule = "@request.auth.id != ''"
    app.save(c)
  },
)
