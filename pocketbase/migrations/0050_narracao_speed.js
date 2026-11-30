// Adaptador de narração — ajuste de velocidade (29/11)
//
// O hook anterior montava voice_settings sem `speed`, então qualquer velocidade
// configurada no provedor era silenciosamente ignorada e a narração saía sempre
// em 1.0. Agora `speed` vem do config do provedor, com limite validado.
//
// Medido na API do ElevenLabs em 29/11:
//   - aceita de 0.7 a 1.2; fora disso responde 400 invalid_voice_settings
//   - 0.7 -> ~22 s | 1.0 -> ~19 s | 1.2 -> ~11,4 s (mesmo texto)
//     => a velocidade é real, mas a voz varia sozinha entre gerações
//        (mesmo texto em 1.0: 18,4 a 19,9 s), então diferença pequena
//        como 1.0 vs 1.1 só aparece na média de várias tomadas.
migrate(
  (app) => {
    let prov
    try {
      prov = app.findRecordById('provedores', 'provelevenlab01')
    } catch (_) {
      prov = null
    }
    if (!prov) return

    let cfg = null
    try {
      cfg = JSON.parse(String(prov.get('config')))
    } catch (_) {
      cfg = null
    }
    if (!cfg || typeof cfg !== 'object') return

    const vs = cfg.voice_settings || {}
    // Carlos pediu 1.1 em 29/11 — levemente mais acelerado que o padrão.
    vs.speed = 1.1
    cfg.voice_settings = vs
    prov.set('config', cfg)

    const obs = String(prov.getString('observacao') || '')
    if (obs.indexOf('speed') < 0) {
      prov.set(
        'observacao',
        obs + (obs ? ' ' : '') + 'speed=1.1 (pedido do Carlos, 29/11). A API aceita de 0.7 a 1.2.',
      )
    }
    app.save(prov)
  },
  (app) => {
    // Ajuste de preferência: reverter não remove o provedor.
  },
)
