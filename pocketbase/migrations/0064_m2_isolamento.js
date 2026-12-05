// M2 — ISOLAMENTO POR CLIENTE (ordem do Carlos, 05/12).
//
// Hoje toda regra é só "estar logado": qualquer usuário lê o dado de qualquer
// cliente. Com um cliente só isso não aparece; no segundo cliente, um veria o
// outro. Esta migration cria o vínculo usuário -> cliente e passa a exigir ele.
//
// DESENHO
//   clientes.usuarios  (relação múltipla com users) = quem pode ver aquele
//   cliente. A regra de cada coleção com campo `cliente` passa a ser:
//       @request.auth.id != '' && cliente.usuarios ?= @request.auth.id
//   Nas coleções que não têm `cliente` direto, a regra atravessa a relação:
//       variantes     -> noticia.cliente.usuarios
//       publicacoes   -> variante.noticia.cliente.usuarios
//       metricas      -> publicacao.variante.noticia.cliente.usuarios
//
// O QUE NÃO ENTRA AQUI (de propósito, e está anotado como pendência)
//   - Coleções de vocabulário/configuração global, sem dono: acoes_midia,
//     provedores, provedor_acao, motivos_descarte, regras_engajamento,
//     rede_tipos. São catálogo do produto, não dado de cliente.
//   - extracoes_* (captura de feed da Fase 1): não têm campo de cliente e são
//     outro pipeline. Ficam como estão até o Carlos decidir se a Fase 1 vira
//     multi-cliente.
//
// TESTE QUE ESTA MIGRATION PREPARA
//   Cria um "Cliente Teste Isolamento" (sem usuário) + uma notícia dele, e um
//   usuário de prova. Depois eu entro como cada usuário pela API e confiro
//   quem vê o quê. Ao final, a limpeza apaga os dados de prova.
//
// RISCO CONHECIDO: se o usuário do Carlos não for vinculado ao cliente
// Treinari, a tela dele fica vazia. Por isso o vínculo é feito no passo 1,
// ANTES de qualquer regra entrar em vigor.

migrate(
  (app) => {
    // ---------------------------------------------------------------- 1. campo
    const clientes = app.findCollectionByNameOrId('clientes')
    const users = app.findCollectionByNameOrId('_pb_users_auth_')

    let jaTem = false
    for (let i = 0; i < clientes.fields.length; i++) {
      if (clientes.fields[i].name === 'usuarios') jaTem = true
    }
    if (!jaTem) {
      clientes.fields.add(
        new RelationField({
          name: 'usuarios',
          collectionId: users.id,
          maxSelect: 99,
          cascadeDelete: false,
        }),
      )
      app.save(clientes)
      console.log('m2: campo clientes.usuarios criado')
    }

    // ------------------------------------------------- 2. vincula o dono
    // Quem já é usuário do sistema e é dono do cliente proprio passa a
    // enxergar aquele cliente. Sem este passo, aplicar as regras esvaziaria
    // a tela dele.
    const donos = []
    try {
      const us = app.findRecordsByFilter('_pb_users_auth_', '', '', 100, 0)
      for (let i = 0; i < us.length; i++) {
        if (String(us[i].getString('email')).toLowerCase() === 'c.moretti@treinari.com.br') {
          donos.push(us[i].id)
        }
      }
    } catch (_) {}

    try {
      const proprio = app.findFirstRecordByFilter('clientes', "tipo = 'proprio'")
      if (donos.length > 0) {
        let atuais = proprio.getStringSlice('usuarios') || []
        for (let d = 0; d < donos.length; d++) {
          if (atuais.indexOf(donos[d]) < 0) atuais.push(donos[d])
        }
        proprio.set('usuarios', atuais)
        app.save(proprio)
        console.log('m2: cliente proprio vinculado a ' + atuais.length + ' usuario(s)')
      }
    } catch (e) {
      console.log('m2: sem cliente proprio para vincular -> ' + e)
    }

    // ---------------------------------------------------------- 3. regras
    // Uma regra para coleção com `cliente` direto.
    const REGRA_CLIENTE = "@request.auth.id != '' && cliente.usuarios ?= @request.auth.id"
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
        c.listRule = REGRA_CLIENTE
        c.viewRule = REGRA_CLIENTE
        c.createRule = REGRA_CLIENTE
        c.updateRule = REGRA_CLIENTE
        c.deleteRule = REGRA_CLIENTE
        app.save(c)
        console.log('m2: regra por cliente em ' + diretas[i])
      } catch (e) {
        console.log('m2: falhou em ' + diretas[i] + ' -> ' + e)
      }
    }

    // Coleções sem `cliente` direto: a regra atravessa a relação.
    const encadeadas = [
      ['variantes', "@request.auth.id != '' && noticia.cliente.usuarios ?= @request.auth.id"],
      [
        'publicacoes',
        "@request.auth.id != '' && variante.noticia.cliente.usuarios ?= @request.auth.id",
      ],
      [
        'metricas',
        "@request.auth.id != '' && publicacao.variante.noticia.cliente.usuarios ?= @request.auth.id",
      ],
    ]
    for (let i = 0; i < encadeadas.length; i++) {
      try {
        const c = app.findCollectionByNameOrId(encadeadas[i][0])
        c.listRule = encadeadas[i][1]
        c.viewRule = encadeadas[i][1]
        c.createRule = encadeadas[i][1]
        c.updateRule = encadeadas[i][1]
        c.deleteRule = encadeadas[i][1]
        app.save(c)
        console.log('m2: regra encadeada em ' + encadeadas[i][0])
      } catch (e) {
        console.log('m2: falhou em ' + encadeadas[i][0] + ' -> ' + e)
      }
    }

    // ------------------------------------------------- teste de isolamento
    // Cliente de prova sem dono, com uma notícia dele. Serve para provar que
    // quem não está vinculado não vê. Removido pela migration 0065.
    let clienteTeste = null
    try {
      clienteTeste = app.findFirstRecordByFilter('clientes', "nome = 'Cliente Teste Isolamento'")
    } catch (_) {
      clienteTeste = null
    }
    if (!clienteTeste) {
      clienteTeste = new Record(app.findCollectionByNameOrId('clientes'))
      clienteTeste.set('nome', 'Cliente Teste Isolamento')
      clienteTeste.set('tipo', 'cliente')
      clienteTeste.set('status', 'ativo')
      clienteTeste.set('publico', false)
      clienteTeste.set(
        'observacao',
        'Criado pela M2 para provar isolamento. Apagar depois do teste.',
      )
      app.save(clienteTeste)
    }

    try {
      app.findFirstRecordByFilter('noticias', "titulo = 'NOTICIA DE TESTE DO CLIENTE ISOLADO'")
    } catch (_) {
      try {
        const n = new Record(app.findCollectionByNameOrId('noticias'))
        n.set('cliente', clienteTeste.id)
        n.set('titulo', 'NOTICIA DE TESTE DO CLIENTE ISOLADO')
        n.set('fonte', 'Teste')
        n.set('url', 'https://exemplo.invalid/teste-isolamento')
        n.set('data_publicacao', new Date().toISOString())
        n.set('relevancia', 'baixa')
        n.set('virou_conteudo', false)
        app.save(n)
        console.log('m2: noticia de teste criada no cliente isolado')
      } catch (e) {
        console.log('m2: nao criei a noticia de teste -> ' + e)
      }
    }

    console.log('m2: concluido')
  },
  (app) => {
    // Reverter M2 = voltar a regra antiga (só "estar logado") e tirar o campo.
    const antiga = "@request.auth.id != ''"
    const nomes = [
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
    try {
      const clientes = app.findCollectionByNameOrId('clientes')
      const restantes = []
      for (let i = 0; i < clientes.fields.length; i++) {
        if (clientes.fields[i].name !== 'usuarios') restantes.push(clientes.fields[i])
      }
      clientes.fields = restantes
      app.save(clientes)
    } catch (_) {}
  },
)
