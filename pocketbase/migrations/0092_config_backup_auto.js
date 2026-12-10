// 0092 — DATA DO ÚLTIMO BACKUP AUTOMÁTICO (10/12/2026).
//
// O job radar_backup_automatico (pocketbase/hooks/backup_automatico.js) grava
// aqui a hora em que a cópia automática subiu para a pasta do Drive. É ela que
// decide, no dia seguinte, se o intervalo (diário/semanal/mensal) já venceu —
// por isso fica no banco e sobrevive a reinício do servidor.
//
// Campo separado de `ultimo_backup_em`, que é do backup manual.
//
// Idempotente: se o campo já existe, não faz nada.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('config_backup')
    if (col.fields.getByName('ultimo_backup_auto_em')) {
      console.log('0092: ultimo_backup_auto_em ja existe, nada a fazer')
      return
    }
    col.fields.add(new DateField({ name: 'ultimo_backup_auto_em' }))
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('config_backup')
    col.fields.removeByName('ultimo_backup_auto_em')
    app.save(col)
  },
)
