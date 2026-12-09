// GUARDA DO CATALOGO — impede a chave de VOLTAR para o banco (#3 de 09/12).
//
// O adaptador ja nao le credencial do banco (patch em gerar_imagem_briefing.js)
// e a migration 0083 limpou o que existia. Este hook fecha a porta de entrada,
// inclusive por edicao direta da API, que nenhuma tela controla.
//
// POR QUE E HOOK DE MODELO, E NAO DE REQUISICAO (medido 09/12)
//   `onRecordUpdateRequest` com lista de colecoes NAO disparou para
//   `provedores` no deploy: o administrador gravou a chave e recebeu 200. O
//   hook de modelo (`onRecordUpdate`) roda em toda gravacao, venha de onde vier
//   — API, hook ou painel —, e valida o DADO, que e o que importa aqui. Como o
//   alvo e "este dado nao pode existir", e o lugar certo.
//
// O QUE ELE RECUSA
//   Campo de nome de credencial com VALOR literal — inclusive do administrador,
//   de proposito: nao e sobre permissao, e sobre o que pode existir num banco
//   que o cliente le.
//
// O QUE ELE ACEITA
//   Marcador de gabarito: "Key {{key_id}}:{{key_secret}}" e instrucao de
//   montagem, nao segredo — o valor entra na chamada, vindo do cofre.
//
// NOMES EXATOS, nunca substring: `acoes_midia.chave` guarda "imagem_cena" e
// `provedores.chave_ref` guarda o NOME do segredo.
//
// 'password' FICA FORA DA LISTA: a troca de senha passa por /users e o
// PocketBase guarda hash, nao texto. Bloquear ali quebraria o login do dono.
//
// CAMPOS VERIFICADOS: so os que guardam JSON livre (config, requisicao). Sao os
// unicos onde uma credencial caberia; um campo de texto comum tem validacao
// propria e bloquear por nome dele daria falso positivo.
onRecordUpdate((e) => {
  const JSON_LIVRES = ['config', 'requisicao']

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
            const t = String(v).trim()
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

  // JSONField volta como array de bytes no JSVM: converter antes de olhar.
  function comoObjeto(valor) {
    if (valor === null || valor === undefined || valor === '') return null
    if (typeof valor === 'string') {
      try {
        return JSON.parse(valor)
      } catch (_) {
        return null
      }
    }
    try {
      const n = valor.length
      if (typeof n === 'number' && n > 0) {
        const u8 = new Uint8Array(n)
        for (let i = 0; i < n; i++) u8[i] = valor[i] & 255
        return JSON.parse(new TextDecoder('utf-8').decode(u8))
      }
    } catch (_) {}
    try {
      return JSON.parse(String(valor))
    } catch (_) {
      return null
    }
  }

  let suspeito = false
  try {
    for (let i = 0; i < JSON_LIVRES.length; i++) {
      const campo = JSON_LIVRES[i]
      const bruto = e.record.get(campo)
      if (bruto === null || bruto === undefined || bruto === '') continue
      const obj = comoObjeto(bruto)
      if (obj && varre(obj, 0)) {
        suspeito = true
        break
      }
    }
  } catch (_) {
    suspeito = false
  }

  if (suspeito) {
    throw new BadRequestError(
      'Segredo nao vai no banco. Cadastre a chave no cofre do Skip e informe aqui so o NOME dela.',
    )
  }

  return e.next()
})
