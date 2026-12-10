// 0086 — CONFIGURACAO DE BACKUP (10/12/2026).
//
// Pedido do Carlos: "Nas configuracoes, crie um local para que o usuario coloque
// o caminho do back-up", com destino na pasta do Drive que ele informou.
//
// COLEÇÃO NOVA `config_backup` — registro único, no mesmo padrao da
// config_geracao_imagem: leitura para quem esta logado, escrita so para
// administrador.
//
// POR QUE UMA COLEÇÃO SO PARA ISSO: o caminho do backup nao e configuracao de
// conteudo e nao pode ser codigo. Fica como DADO, com "quando mudou" gravado,
// igual a receita do tipo e ao gabarito de provedor.
//
// O CAMPO `pasta_google_drive` aceita os DOIS formatos, e isso e de proposito:
//   - o LINK da pasta (o que a pessoa tem na mao, do jeito que ela copia);
//   - o ID da pasta (a forma que a API usa).
// `drive_folder_id` e preenchido pelo sistema a partir do link. Ninguem precisa
// saber o que e um "folder id".
//
// A FREQUENCIA nasce "manual": nada roda sozinho sem o dono escolher a cadencia.
migrate(
  (app) => {
    let jaExiste = false
    try {
      app.findCollectionByNameOrId('config_backup')
      jaExiste = true
    } catch (_) {
      jaExiste = false
    }
    if (jaExiste) {
      console.log('0086: config_backup ja existe, nada a fazer')
      return
    }

    const col = new Collection({
      name: 'config_backup',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != '' && @request.auth.administrador = true",
      updateRule: "@request.auth.id != '' && @request.auth.administrador = true",
      deleteRule: "@request.auth.id != '' && @request.auth.administrador = true",
      fields: [
        { name: 'nome', type: 'text', max: 120 },
        {
          name: 'pasta_google_drive',
          type: 'text',
          max: 500,
          help: 'Cole o link da pasta do Google Drive (ou o ID). O sistema extrai o ID do link.',
        },
        {
          name: 'drive_folder_id',
          type: 'text',
          max: 200,
          help: 'Preenchido pelo sistema a partir do link.',
        },
        {
          name: 'frequencia',
          type: 'select',
          maxSelect: 1,
          values: ['manual', 'diario', 'semanal', 'mensal'],
        },
        { name: 'manter_ultimos', type: 'number', min: 1, max: 365 },
        { name: 'ativo', type: 'bool' },
        { name: 'ultimo_backup_em', type: 'date' },
        { name: 'ultimo_backup_registros', type: 'number' },
        { name: 'ultimo_backup_arquivo', type: 'text', max: 300 },
        { name: 'observacao', type: 'text', max: 2000 },
      ],
      indexes: ['CREATE INDEX idx_cfgbackup_nome ON config_backup (nome)'],
    })
    app.save(col)

    const rec = new Record(col)
    rec.set('nome', 'Backup do Radar')
    rec.set(
      'pasta_google_drive',
      'https://drive.google.com/drive/folders/1O6txKupHx4NqSiNtQZodmIZthltXvaDy?usp=drive_link',
    )
    rec.set('drive_folder_id', '1O6txKupHx4NqSiNtQZodmIZthltXvaDy')
    rec.set('frequencia', 'manual')
    rec.set('manter_ultimos', 12)
    rec.set('ativo', true)
    rec.set(
      'observacao',
      'Destino definido em 10/12. Frequencia manual: o backup nao roda sozinho ate o dono escolher a cadencia.',
    )
    app.save(rec)
    console.log('0086: config_backup criada com a pasta do Drive informada')
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('config_backup')
      app.delete(col)
    } catch (_) {}
  },
)
