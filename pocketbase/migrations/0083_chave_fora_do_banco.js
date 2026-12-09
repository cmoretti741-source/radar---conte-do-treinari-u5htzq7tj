// 0083 — CHAVE DE PROVEDOR FORA DO BANCO (#3 do pacote de 09/12).
//
// O QUE ESTAVA ERRADO (medido 09/12)
//   O adaptador de imagem (gerar_imagem_briefing.js) lia a credencial do
//   Higgsfield PRIMEIRO de `provedores.config.key_id / key_secret` — o cadastro
//   de provedor, que é editável pela tela de Motores e legível por qualquer
//   usuário logado. Digitada ali, a chave virava segredo em texto num banco
//   que o cliente lê. Segredo tem UM lugar: o cofre ($secrets).
//
// O QUE ESTA MIGRAÇÃO FAZ
//   Varre `provedores.config` e remove `key_id` e `key_secret` que já estejam
//   gravados. O resto do config (modelo, voice_id, nomes de secret) continua.
//   Não apaga o provedor: apagar configuração viva quebraria a geração.
//
// O QUE NÃO FAZ
//   Não muda o adaptador — isso é o patch em gerar_imagem_briefing.js, no mesmo
//   lote. A migração sem o patch só limparia o banco; o patch sem a migração
//   deixaria a chave gravada e sem uso. Os dois juntos é que fecham.
//
// Reverter não devolve as chaves: elas foram removidas de propósito e vivem no
// cofre. Down fica vazio por isso.
migrate(
  (app) => {
    // JSONField pode vir como string JSON ou como array de bytes (JSVM).
    function comoObjeto(valor) {
      if (valor === null || valor === undefined || valor === '') return null
      if (typeof valor === 'string') {
        try {
          const o = JSON.parse(valor)
          return o && typeof o === 'object' ? o : null
        } catch (_) {
          return null
        }
      }
      try {
        const n = valor.length
        if (typeof n === 'number' && n > 0) {
          const u8 = new Uint8Array(n)
          for (let i = 0; i < n; i++) u8[i] = valor[i] & 255
          const o = JSON.parse(new TextDecoder('utf-8').decode(u8))
          return o && typeof o === 'object' ? o : null
        }
      } catch (_) {}
      try {
        const o = JSON.parse(String(valor))
        return o && typeof o === 'object' ? o : null
      } catch (_) {
        return null
      }
    }

    let limpos = 0
    let provs = []
    try {
      provs = app.findRecordsByFilter('provedores', '', '', 100, 0)
    } catch (_) {
      provs = []
    }

    for (let i = 0; i < provs.length; i++) {
      const rec = provs[i]
      const cfg = comoObjeto(rec.get('config'))
      if (!cfg) continue
      let mudou = false
      if (Object.prototype.hasOwnProperty.call(cfg, 'key_id')) {
        delete cfg.key_id
        mudou = true
      }
      if (Object.prototype.hasOwnProperty.call(cfg, 'key_secret')) {
        delete cfg.key_secret
        mudou = true
      }
      if (mudou) {
        rec.set('config', cfg)
        app.save(rec)
        limpos++
        console.log('0083: chave removida do config do provedor ' + rec.getString('nome'))
      }
    }

    console.log('0083: ' + String(limpos) + ' provedor(es) limpo(s)')
  },
  (app) => {
    // Nada a reverter: a chave não volta para o banco.
  },
)
