// 0082 — PAPEL `administrador` E CATÁLOGO DO PRODUTO SOMENTE LEITURA.
//
// Pedido do Carlos, 09/12/2026: "faça as 3" (pacote de segurança apresentado
// depois da nota 7/10). Esta é a #2 — "catálogo com dono", na opção A que ele
// aprovou: o catálogo é do produto, o cliente lê, só o administrador escreve.
//
// O QUE ESTAVA ERRADO (medido 09/12)
//   `acoes_midia`, `provedores`, `provedor_acao`, `config_geracao_imagem`,
//   `regras_engajamento` e as `extracoes_*` tinham CRUD completo para
//   "@request.auth.id != ''" — ou seja, QUALQUER pessoa logada criava, alterava
//   e apagava o catálogo do produto. O usuário de um cliente podia apagar um
//   gabarito e quebrar a geração de todos os outros.
//
// POR QUE UM CAMPO, E NÃO UMA ROTA DE ADMIN
//   A tela de Motores e a aba "Geração de imagem" editam essas coleções direto
//   pelo SDK. Trocar as três telas por uma rota de admin aumentaria o risco sem
//   ganho: o campo `administrador` deixa a tela funcionando como está para quem
//   é dono, e o guarda (pocketbase/hooks/guarda_usuario.js) impede que um
//   usuário comum ligue a flag no próprio registro.
//
// ESCOPO: leitura para todo logado; escrita só com `administrador = true`.
// `extracoes_*` entra junto porque é catálogo/pipeline do produto, não dado de
// cliente. Se um dia virar multi-cliente, a decisão é dele — está anotado.
migrate(
  (app) => {
    // ---------------------------------------------------------- 1) o campo
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    if (!users.fields.getByName('administrador')) {
      users.fields.add(new BoolField({ name: 'administrador' }))
      app.save(users)
      console.log('0082: campo users.administrador criado')
    }

    // ------------------------------------------------- 2) o dono é admin
    // Sem este passo, ele perderia a escrita na própria tela de Motores ao
    // aplicar a regra. O e-mail é o mesmo que o primeiro acesso já usa.
    try {
      const dono = app.findAuthRecordByEmail('_pb_users_auth_', 'c.moretti@treinari.com.br')
      if (!dono.getBool('administrador')) {
        dono.set('administrador', true)
        app.save(dono)
        console.log('0082: dono marcado como administrador')
      }
    } catch (e) {
      console.log('0082: dono não encontrado para marcar como administrador -> ' + e)
    }

    // --------------------------------------------------------- 3) regras
    const LE = "@request.auth.id != ''"
    const ESCREVE = "@request.auth.id != '' && @request.auth.administrador = true"
    const GLOBAIS = [
      'acoes_midia',
      'provedores',
      'provedor_acao',
      'config_geracao_imagem',
      'regras_engajamento',
      'extracoes_config',
      'extracoes_feeds',
      'extracoes_noticias',
      'extracoes_fatos',
      'extracoes_erros',
      'extracoes_prompt',
    ]
    for (let i = 0; i < GLOBAIS.length; i++) {
      try {
        const c = app.findCollectionByNameOrId(GLOBAIS[i])
        c.listRule = LE
        c.viewRule = LE
        c.createRule = ESCREVE
        c.updateRule = ESCREVE
        c.deleteRule = ESCREVE
        app.save(c)
        console.log('0082: regra aplicada em ' + GLOBAIS[i])
      } catch (e) {
        console.log('0082: falhou em ' + GLOBAIS[i] + ' -> ' + e)
      }
    }

    console.log('0082: concluído')
  },
  (app) => {
    // Volta ao estado anterior: logado escreve.
    const ANTIGA = "@request.auth.id != ''"
    const GLOBAIS = [
      'acoes_midia',
      'provedores',
      'provedor_acao',
      'config_geracao_imagem',
      'regras_engajamento',
      'extracoes_config',
      'extracoes_feeds',
      'extracoes_noticias',
      'extracoes_fatos',
      'extracoes_erros',
      'extracoes_prompt',
    ]
    for (let i = 0; i < GLOBAIS.length; i++) {
      try {
        const c = app.findCollectionByNameOrId(GLOBAIS[i])
        c.listRule = ANTIGA
        c.viewRule = ANTIGA
        c.createRule = ANTIGA
        c.updateRule = ANTIGA
        c.deleteRule = ANTIGA
        app.save(c)
      } catch (_) {}
    }
    try {
      const users = app.findCollectionByNameOrId('_pb_users_auth_')
      if (users.fields.getByName('administrador')) {
        users.fields.removeByName('administrador')
        app.save(users)
      }
    } catch (_) {}
  },
)
