migrate(
  (app) => {
    const regras = [
      {
        tipo_rede: 'instagram',
        limite_caracteres: 2200,
        gancho_ate: 125,
        max_hashtags: 5,
        cta_obrigatorio: true,
        formatos_permitidos: 'reel, carrossel, estatico',
        melhor_horario: '18:00 as 21:00',
      },
      {
        tipo_rede: 'linkedin',
        limite_caracteres: 3000,
        gancho_ate: 210,
        max_hashtags: 2,
        cta_obrigatorio: false,
        formatos_permitidos: 'artigo, carrossel, estatico',
        melhor_horario: '07:00 as 09:00',
      },
      {
        tipo_rede: 'facebook',
        limite_caracteres: 63206,
        gancho_ate: 200,
        max_hashtags: 3,
        cta_obrigatorio: false,
        formatos_permitidos: 'estatico, carrossel, reel',
        melhor_horario: '12:00 as 14:00',
      },
      {
        tipo_rede: 'youtube',
        limite_caracteres: 5000,
        gancho_ate: 100,
        max_hashtags: 3,
        cta_obrigatorio: true,
        formatos_permitidos: 'video',
        melhor_horario: '17:00 as 20:00',
      },
    ]

    for (let i = 0; i < regras.length; i++) {
      const r = regras[i]
      let existe = null
      try {
        existe = app.findFirstRecordByData('regras_engajamento', 'tipo_rede', r.tipo_rede)
      } catch (_) {
        existe = null
      }
      if (existe) continue

      const rec = new Record(app.findCollectionByNameOrId('regras_engajamento'))
      rec.set('tipo_rede', r.tipo_rede)
      rec.set('limite_caracteres', r.limite_caracteres)
      rec.set('gancho_ate', r.gancho_ate)
      rec.set('max_hashtags', r.max_hashtags)
      rec.set('cta_obrigatorio', r.cta_obrigatorio)
      rec.set('formatos_permitidos', r.formatos_permitidos)
      rec.set('melhor_horario', r.melhor_horario)
      app.save(rec)
    }
  },
  (app) => {
    // Regras sao dado de configuracao editavel: reverter nao apaga.
  },
)
