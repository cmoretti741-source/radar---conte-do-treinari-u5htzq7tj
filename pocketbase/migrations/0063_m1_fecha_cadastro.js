// M1 — FECHA O CADASTRO PÚBLICO (medido em 05/12/2026).
//
// O que estava acontecendo: `users.createRule = ""`, e string vazia, no
// PocketBase, significa PÚBLICO. Qualquer pessoa criava conta sozinha em
// /api/collections/users/records e, como todas as coleções usam "estar logado"
// como única condição, passava a ler variantes não publicadas, notícias,
// briefings, regras de texto e clientes.
//
// Prova que foi medida antes da correção: POST com um e-mail JÁ EXISTENTE
// devolvia 400 validation_not_unique, não 403. Ou seja, passava pela
// autorização e só parava na validação de dado.
//
// A correção é `createRule = null` = somente superusuário cria conta.
//
// POR QUE ISSO NÃO QUEBRA O PRIMEIRO ACESSO: a tela de entrada não usa o
// endpoint de cadastro. Ela chama /backend/v1/acesso/primeiro-acesso, que roda
// em hook com $app.save() — o hook executa como superusuário e não passa pelas
// regras da coleção. O e-mail autorizado continua sendo um só (MAILBOX_OWNER),
// e a rota segue recusando qualquer outro.
//
// O que NÃO foi mexido: listRule/viewRule/updateRule/deleteRule continuam
// `id = @request.auth.id` — cada usuário enxerga e edita só o próprio cadastro.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    // null = somente superusuário. Ninguém cria conta pelo endpoint público.
    users.createRule = null
    app.save(users)
    console.log('m1: cadastro publico fechado (users.createRule = null)')
  },
  (app) => {
    // Reverter M1 = reabrir o cadastro. Só use se souber o que está fazendo:
    // isso devolve o estado em que qualquer pessoa cria conta e lê tudo.
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    users.createRule = ''
    app.save(users)
  },
)
