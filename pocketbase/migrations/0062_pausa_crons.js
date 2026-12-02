// TRAVA DO RADAR — ordem do Carlos em 01/12: "não baixe mais notícias até
// segunda ordem".
//
// O cronAdd só registra o horário; quem decide se o job roda é a linha em
// `_cron_settings`. Job sem linha (ou com disabled=false) FECHA. Então a pausa
// é uma linha com o MESMO id passado ao cronAdd e disabled=true.
//
// Pausados aqui:
//   radar_fase1_captura  — baixa os feeds RSS e extrai fato, a cada 2 horas
//   radar_disparo_2a4a6a — dispara a geração do dia (e o motor coleta notícia)
//
// Para religar: nova migration que faça upsert das mesmas linhas com
// disabled=false. NÃO apagar o cronAdd no hook — a trava tem que ser reversível
// sem redeploy de código.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('_cron_settings')
    const jobs = [
      [
        'radar_fase1_captura',
        'Pausado por ordem do Carlos em 01/12/2026: parar de baixar noticias.',
      ],
      [
        'radar_disparo_2a4a6a',
        'Pausado por ordem do Carlos em 01/12/2026: parar de baixar noticias.',
      ],
    ]

    for (let i = 0; i < jobs.length; i++) {
      const job = jobs[i][0]
      let row = null
      try {
        row = app.findFirstRecordByData('_cron_settings', 'job', job)
      } catch (_) {
        row = null
      }
      if (!row) {
        row = new Record(col)
        row.set('job', job)
      }
      row.set('disabled', true)
      row.set('reason', jobs[i][1])
      app.save(row)
      console.log('radar: cron pausado -> ' + job)
    }
  },
  (app) => {
    // Reverter a trava = religar os dois jobs (disabled=false).
    const jobs = ['radar_fase1_captura', 'radar_disparo_2a4a6a']
    for (let i = 0; i < jobs.length; i++) {
      try {
        const row = app.findFirstRecordByData('_cron_settings', 'job', jobs[i])
        row.set('disabled', false)
        row.set('reason', 'reactivado')
        app.save(row)
      } catch (_) {}
    }
  },
)
