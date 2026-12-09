// GUARDA DO CATALOGO — impede a chave de VOLTAR para o banco (#3 de 09/12).
//
// O adaptador ja nao le credencial do banco (patch em gerar_imagem_briefing.js)
// e a migration 0083 limpou o que existia. Este hook fecha a porta de entrada,
// inclusive por edicao direta da API, que nenhuma tela controla.
//
// O QUE ELE RECUSA
//   Atualizar registro com campo de nome de credencial e VALOR literal —
//   inclusive do administrador, de proposito: aqui nao e sobre permissao, e
//   sobre o que pode existir num banco que o cliente le.
//
// O QUE ELE ACEITA
//   Marcador de gabarito: "Key {{key_id}}:{{key_secret}}" e instrucao de
//   montagem, nao segredo — o valor entra na chamada, vindo do cofre. Basta o
//   texto conter "{{" para passar.
//
// NOMES EXATOS, nunca substring: `acoes_midia.chave` guarda "imagem_cena" e
// `provedores.chave_ref` guarda o NOME do segredo. Bloquear por pedaco de nome
// quebraria os dois.
//
// 'password' FICA FORA DA LISTA: a troca de senha passa por /users e o
// PocketBase guarda hash, nao texto. Bloquear ali quebraria o login do dono.
//
// SO UPDATE: a criacao no catalogo ja e exclusiva do administrador (0082), e
// um segundo hook no mesmo arquivo nao e confiavel no Skip.
onRecordUpdateRequest(
  (e) => {
    if (e.hasSuperuserAuth()) return e.next()

    let corpo = {}
    try {
      corpo = e.requestInfo().body || {}
    } catch (_) {
      return e.next()
    }

    function varre(valor, profundidade) {
      if (profundidade > 8 || valor === null || valor === undefined) return false
      if (Array.isArray(valor)) {
        for (let i = 0; i < valor.length; i++) {
          if (varre(valor[i], profundidade + 1)) return true
        }
        return false
      }
      if (typeof valor === 'object') {
        const NOMES = [
          'key_id',
          'key_secret',
          'api_key',
          'apikey',
          'apiKey',
          'secret',
          'senha',
          'authorization',
          'bearer',
          'chave_api',
          'chave_secreta',
        ]
        const chaves = Object.keys(valor)
        for (let i = 0; i < chaves.length; i++) {
          const k = String(chaves[i])
          const v = valor[k]
          if (NOMES.indexOf(k) >= 0) {
            if (typeof v === 'string') {
              const t = v.trim()
              if (t !== '' && t.indexOf('{{') < 0) return true
            } else if (typeof v === 'number') {
              return true
            }
          }
          if (varre(v, profundidade + 1)) return true
        }
        return false
      }
      return false
    }

    let suspeito = false
    try {
      suspeito = varre(corpo, 0)
    } catch (_) {
      suspeito = false
    }

    if (suspeito) {
      return e.forbiddenError(
        'Segredo nao vai no banco. Cadastre a chave no cofre do Skip e informe aqui so o NOME dela.',
      )
    }

    return e.next()
  },
  'provedores',
  'provedor_acao',
  'config_geracao_imagem',
  'acoes_midia',
)
