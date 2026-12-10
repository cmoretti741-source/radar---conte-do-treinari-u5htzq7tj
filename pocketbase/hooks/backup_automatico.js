// BACKUP AUTOMÁTICO — job diário que decide sozinho se o intervalo venceu (10/12/2026).
//
// O QUE FAZ: roda todo dia e lê config_backup. Só age quando TODOS valem:
//   - backup ligado (ativo = true);
//   - frequência é diario, semanal ou mensal (manual não tem job);
//   - pasta do Drive gravada (drive_folder_id, preenchido por caminho_backup.js);
//   - o intervalo desde ultimo_backup_auto_em já venceu (ou nunca rodou).
// Se qualquer coisa faltar, não faz nada e não grava erro.
//
// POR QUE DECIDE PELO BANCO (e não por um agendamento de 1, 7 ou 30 dias): o
// registro ultimo_backup_auto_em sobrevive a reinício do servidor; um cron
// que conta dias a partir do boot perderia a conta.
//
// O FLUXO é o mesmo do botão "Fazer um backup agora": dump das mesmas colecoes
// de backup_exportar.js, JSON na pasta, pela conta do DONO (executeAsOwner,
// mesma rota de conector_dono.js). A lista de colecoes está COPIADA de
// backup_exportar.js — o JSVM não deixa um hook importar outro. Se a lista
// mudar lá, mude aqui também.
//
// FOLGA DE 2 HORAS: o job roda todo dia no mesmo horário; sem folga, a rodada
// de hoje cairia uns segundos antes do fim do intervalo e pularia um dia.

cronAdd('radar_backup_automatico', '30 6 * * *', () => {
  const DIA_MS = 24 * 60 * 60 * 1000
  const FOLGA_MS = 2 * 60 * 60 * 1000
  const INTERVALO_DIAS = { diario: 1, semanal: 7, mensal: 30 }

  let reg = null
  try {
    const recs = $app.findRecordsByFilter('config_backup', '', '', 1, 0)
    if (recs.length > 0) reg = recs[0]
  } catch (err) {
    console.warn('backup automatico: config_backup indisponivel', String(err).substring(0, 120))
    return
  }
  if (!reg) return

  const frequencia = String(reg.getString('frequencia') || '')
  const pastaId = String(reg.getString('drive_folder_id') || '')
  if (!reg.getBool('ativo')) return
  if (!INTERVALO_DIAS[frequencia]) return
  if (pastaId === '') return

  // Intervalo ainda não venceu? Então não faz nada.
  const ultimo = String(reg.getString('ultimo_backup_auto_em') || '')
  if (ultimo !== '') {
    const t = new Date(ultimo.replace(' ', 'T')).getTime()
    if (!isNaN(t) && Date.now() - t < INTERVALO_DIAS[frequencia] * DIA_MS - FOLGA_MS) return
  }

  // Mesmo dump de backup_exportar.js (lista copiada; ver cabeçalho).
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

  const agora = new Date()
  const p = (n) => String(n).padStart(2, '0')
  const nomeArquivo =
    'backup-radar_auto_' +
    agora.getUTCFullYear() +
    '-' +
    p(agora.getUTCMonth() + 1) +
    '-' +
    p(agora.getUTCDate()) +
    '_' +
    p(agora.getUTCHours()) +
    p(agora.getUTCMinutes()) +
    '.json'

  const conteudo = JSON.stringify(
    {
      tipo: 'backup-radar',
      quando: agora.toISOString(),
      colecoes: COLECOES.length,
      total_registros: total,
      dados: dados,
    },
    null,
    2,
  )

  // Conta do DONO, a mesma passagem usada pelo botão manual.
  let r
  try {
    r = $connectors.executeAsOwner('GOOGLEDRIVE_CREATE_FILE', {
      name: nomeArquivo,
      mimeType: 'application/json',
      parents: [pastaId],
      content: conteudo,
    })
  } catch (err) {
    console.warn('backup automatico: conta do dono nao atendeu', String(err).substring(0, 120))
    return
  }
  if (!r || r.successful !== true) {
    console.warn('backup automatico: Drive recusou', String((r && r.error) || '').substring(0, 120))
    return
  }

  // Só marca como feito depois que o Drive confirmou; falha = tenta no dia seguinte.
  reg.set('ultimo_backup_auto_em', agora.toISOString())
  $app.save(reg)
  console.log('backup automatico gravado', nomeArquivo, total)
})
