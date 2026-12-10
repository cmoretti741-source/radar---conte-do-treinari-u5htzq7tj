// CONECTOR COM A CONTA DO DONO — rota de passagem (10/12/2026, v0.0.412).
//
// POR QUE EXISTE: a rota injetada /api/skip/connectors/execute fala sempre com
// a conta do usuário logado. O Drive do Carlos é a conta dele (a mesma da
// entrega dos criativos), e o app inteiro — para todo visitante — age com ela
// (owner_toolkits: googledrive). Frontend não alcança essa conta: só um hook,
// via $connectors.executeAsOwner. Esta rota é essa passagem.
//
// O QUE ELA NÃO É: um OAuth novo, chave, ou mecanismo paralelo. O caminho do
// backup continua o mesmo — EditorBackup.tsx -> subirArquivoTexto ->
// GOOGLEDRIVE_CREATE_FILE — só muda de conta de quem é a pasta.
//
// SEGURANÇA (regra da plataforma): nenhum argumento vem do pedido. O tool tem
// que ser um dos desta lista branca (hoje só os que o backup usa), e o id da
// pasta NUNCA vem daqui: o frontend lê o id gravado em config_backup
// (drive_folder_id), campo que só o dono escreve — passá-lo pelo corpo da rota
// deixaria qualquer visitante escolher pasta na conta do dono. Aqui o hook lê
// o id do registro do próprio banco, DENTRO do callback (a JSVM executa cada
// callback em pool próprio: função de topo não é visível lá).
//
// ERRO: o r.error do provedor não vai para o cliente — pode carregar detalhe da
// conta do dono. O cliente recebe um motivo em português, sem detalhe interno.
routerAdd(
  'POST',
  '/backend/v1/connectors/owner',
  (e) => {
    if (!(e.auth && e.auth.id)) return e.unauthorizedError('Precisa estar autenticado.')

    const info = e.requestInfo()
    const body = (info && info.body) || {}
    const tool = String(body.tool || '')
    const args = body.args && typeof body.args === 'object' ? body.args : {}

    // Lista branca: o que o fluxo do Drive deste app realmente chama.
    const PERMITIDOS = [
      'GOOGLEDRIVE_CREATE_FILE',
      'GOOGLEDRIVE_CREATE_FOLDER',
      'GOOGLEDRIVE_FIND_FILE',
    ]
    if (PERMITIDOS.indexOf(tool) === -1) {
      return e.json(400, {
        successful: false,
        data: null,
        error: 'Ferramenta não permitida: ' + tool,
      })
    }

    // A pasta de destino do backup, gravada em config_backup.drive_folder_id
    // pelo hook caminho_backup.js — lida do cadastro, nunca do pedido.
    let pastaId = ''
    try {
      const recs = $app.findRecordsByFilter('config_backup', '', '', 1, 0)
      if (recs.length > 0) pastaId = String(recs[0].get('drive_folder_id') || '')
    } catch (err) {
      console.warn('pastaDestinoBackup falhou', String(err).substring(0, 120))
    }
    if (pastaId === '') {
      return e.json(400, {
        successful: false,
        data: null,
        error:
          'Pasta de destino não configurada. Cole o link da pasta na aba Backup da Configuração e clique em Salvar caminho.',
      })
    }
    args.parents = [pastaId]

    let r
    try {
      r = $connectors.executeAsOwner(tool, args)
    } catch (err) {
      const msg = String((err && err.message) || err || '')
      // 503 = conectores não habilitados para o app (falta a confirmação do
      // dono nos Conectores). Mensagem em português, sem detalhe da conta.
      if (msg.indexOf('not enabled') !== -1 || (err && err.status === 503)) {
        return e.json(503, {
          successful: false,
          data: null,
          error:
            'O uso da conta do dono do Drive ainda não está habilitado para este app. Confirme a autorização nos Conectores e tente de novo.',
        })
      }
      return e.json(502, {
        successful: false,
        data: null,
        error: 'Não consegui falar com o Google Drive agora. Tente de novo em instantes.',
      })
    }

    if (!r || r.successful !== true) {
      const motivo =
        r && typeof r.error === 'string' && r.error !== ''
          ? r.error
          : 'O Google Drive recusou a operação.'
      return e.json(200, {
        successful: false,
        data: null,
        error: 'O Drive respondeu: ' + motivo,
      })
    }

    return e.json(200, { successful: true, data: r.data, error: null })
  },
  $apis.requireAuth(),
)
