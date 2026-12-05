// M2c — OPERADOR CORRETO (medido 05/12 com o diagnóstico em produção).
//
// O QUE ESTAVA ERRADO
//   `usuarios ?= @request.auth.id` devolve 0 para todo mundo, INCLUSIVE para o
//   usuário que está dentro da lista. Não é a regra: é a sintaxe.
//
// MEDIDO (rota /backend/v1/m2/diag, filtro direto no banco, uid real):
//   usuarios ?= "3r59dz5gcpvosgz"        -> 0        (ERRADO, silencioso)
//   usuarios ~ "3r59dz5gcpvosgz"         -> 1        (funciona, mas é substring)
//   usuarios.id ?= "3r59dz5gcpvosgz"     -> 1        (CORRETO e exato)
//
//   Ou seja: em relação múltipla o PocketBase v0.36 compara pelo campo
//   qualificador `.id`, não pelo id solto. `?=` é igualdade exata na lista.
//
// Por isso a regra passa a ser `usuarios.id ?= @request.auth.id`.
// Efeito colateral do erro: enquanto a sintaxe era a errada, o sistema NEGAVA
// tudo — nunca abriu nada. Fechado por engano, mas fechado.
//
// A criação continua exigindo só "estar logado" (pendência M2b declarada):
// na criação o PocketBase não carrega a relação `cliente` -> `usuarios`.
migrate(
  (app) => {
    // clientes: leitura por vínculo, escrita só de superusuário (ninguém se
    // adiciona à lista de outro cliente).
    const clientes = app.findCollectionByNameOrId('clientes')
    clientes.listRule = "@request.auth.id != '' && usuarios.id ?= @request.auth.id"
    clientes.viewRule = "@request.auth.id != '' && usuarios.id ?= @request.auth.id"
    clientes.createRule = null
    clientes.updateRule = null
    clientes.deleteRule = null
    app.save(clientes)

    const REGRA = "@request.auth.id != '' && cliente.usuarios.id ?= @request.auth.id"
    const LOGADO = "@request.auth.id != ''"

    const diretas = [
      'noticias',
      'termos',
      'fontes',
      'canais',
      'calendario_publicacao',
      'tipos_criativo',
      'marcas',
      'regras_texto',
      'disparos',
      'geracoes',
      'provedor_acao_padrao',
    ]
    for (let i = 0; i < diretas.length; i++) {
      try {
        const c = app.findCollectionByNameOrId(diretas[i])
        c.listRule = REGRA
        c.viewRule = REGRA
        c.updateRule = REGRA
        c.deleteRule = REGRA
        c.createRule = LOGADO
        app.save(c)
      } catch (e) {
        console.log('m2c: falhou ' + diretas[i] + ' -> ' + e)
      }
    }

    const encadeadas = [
      ['variantes', "@request.auth.id != '' && noticia.cliente.usuarios.id ?= @request.auth.id"],
      [
        'publicacoes',
        "@request.auth.id != '' && variante.noticia.cliente.usuarios.id ?= @request.auth.id",
      ],
      [
        'metricas',
        "@request.auth.id != '' && publicacao.variante.noticia.cliente.usuarios.id ?= @request.auth.id",
      ],
    ]
    for (let i = 0; i < encadeadas.length; i++) {
      try {
        const c = app.findCollectionByNameOrId(encadeadas[i][0])
        c.listRule = encadeadas[i][1]
        c.viewRule = encadeadas[i][1]
        c.updateRule = encadeadas[i][1]
        c.deleteRule = encadeadas[i][1]
        c.createRule = LOGADO
        app.save(c)
      } catch (e) {
        console.log('m2c: falhou ' + encadeadas[i][0] + ' -> ' + e)
      }
    }

    console.log('m2c: regras por cliente com o operador correto (.id ?=)')
  },
  (app) => {
    const antiga = "@request.auth.id != ''"
    const nomes = [
      'clientes',
      'noticias',
      'termos',
      'fontes',
      'canais',
      'calendario_publicacao',
      'tipos_criativo',
      'marcas',
      'regras_texto',
      'disparos',
      'geracoes',
      'provedor_acao_padrao',
      'variantes',
      'publicacoes',
      'metricas',
    ]
    for (let i = 0; i < nomes.length; i++) {
      try {
        const c = app.findCollectionByNameOrId(nomes[i])
        c.listRule = antiga
        c.viewRule = antiga
        c.createRule = antiga
        c.updateRule = antiga
        c.deleteRule = antiga
        app.save(c)
      } catch (_) {}
    }
  },
)
