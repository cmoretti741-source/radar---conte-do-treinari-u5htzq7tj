// BACKUP DO BANCO — rota DO SISTEMA (10/12/2026).
//
// Bloqueio 3 da versao 1. A plataforma nao expoe backup nem restauracao por
// ferramenta, e antigamente o backup do provedor era o unico que existia. Aqui
// o proprio sistema entrega a exportacao.
//
// AUTORIZACAO: sessao de usuario, SOMENTE. Antes esta rota era `zz_backup_prova`
// com chave propria, so para provar o ciclo exportar/apagar/restaurar. A prova
// foi feita (235 registros, 15 campos identicos na volta) e agora ela fica de
// pe como funcao do sistema, sem chave fixa.
//
// O QUE EXPORTA: as 28 colecoes de negocio, em JSON. NAO exporta users — o
// backup de dado nao carrega senha nem token; usuario se recria por convite.
//
// O QUE NAO EXPORTA: o binario dos arquivos gerados (pecas, cenas, audio). O
// JSON guarda o NOME do arquivo em cada registro; o conteudo fica no
// armazenamento da plataforma. Restaurar o binario e outro trabalho, e depende
// de decidir onde ele vai morar.
//
// COMO USAR: pegue a sessao no painel (o navegador ja tem) e chame
// POST /backend/v1/backup/exportar com o cabeçalho Authorization.
routerAdd('POST', '/backend/v1/backup/exportar', (e) => {
  if (!(e.auth && e.auth.id)) return e.unauthorizedError('Precisa estar autenticado.')

  const COLECOES = [
    'clientes',
    'termos',
    'fontes',
    'canais',
    'calendario_publicacao',
    'tipos_criativo',
    'regras_engajamento',
    'marcas',
    'noticias',
    'variantes',
    'publicacoes',
    'metricas',
    'disparos',
    'motivos_descarte',
    'acoes_midia',
    'provedores',
    'provedor_acao',
    'provedor_acao_padrao',
    'geracoes',
    'rede_tipos',
    'regras_texto',
    'extracoes_config',
    'extracoes_feeds',
    'extracoes_prompt',
    'extracoes_noticias',
    'extracoes_fatos',
    'extracoes_erros',
    'config_geracao_imagem',
  ]

  const dados = {}
  const contagem = {}
  let total = 0

  for (let i = 0; i < COLECOES.length; i++) {
    const nome = COLECOES[i]
    const linhas = []
    try {
      const recs = $app.findRecordsByFilter(nome, '', '', 0, 0)
      for (let r = 0; r < recs.length; r++) {
        const rec = recs[r]
        const obj = { id: rec.id }
        const campos = rec.collection().fields
        for (let f = 0; f < campos.length; f++) {
          const campo = campos[f]
          obj[campo.name] = rec.get(campo.name)
        }
        linhas.push(obj)
      }
      dados[nome] = linhas
      contagem[nome] = linhas.length
      total += linhas.length
    } catch (err) {
      dados[nome] = []
      contagem[nome] = 'ERRO: ' + String(err).substring(0, 80)
    }
  }

  return e.json(200, {
    ok: true,
    quando: new Date().toISOString(),
    colecoes: COLECOES.length,
    total_registros: total,
    contagem: contagem,
    dados: dados,
  })
})
