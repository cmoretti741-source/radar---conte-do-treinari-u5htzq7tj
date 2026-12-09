// GUARDA DO CATALOGO - impede a chave de VOLTAR para o banco (#3 de 09/12).
//
// O adaptador ja nao le credencial do banco (patch em gerar_imagem_briefing.js)
// e a migration 0083 limpou o que existia. Este hook fecha a porta de entrada,
// inclusive por edicao direta da API, que nenhuma tela controla.
//
// POR QUE E HOOK DE MODELO, E NAO DE REQUISICAO (medido 09/12)
//   `onRecordUpdateRequest` com lista de colecoes NAO disparou para
//   `provedores` no deploy: o administrador gravou a chave e recebeu 200. O
//   hook de modelo (`onRecordUpdate`) roda em toda gravacao, venha de onde vier,
//   e valida o DADO - que e o que importa aqui.
//
// DUAS CAMADAS, porque uma so nao pega tudo (medido 09/12):
//   1. CHAVE PELO NOME: campo com nome de credencial e valor literal. Pega
//      `config.key_id`, `config.api_key` e afins.
//   2. CHAVE PELO FORMATO: campo de texto cujo valor tem cara de credencial,
//      mesmo com nome inocente. Pega `autenticacao: "Key 998877:abcdef"`, que
//      passou pela camada 1 porque o nome nao estava na lista.
//
// O QUE ELE ACEITA
//   Marcador de gabarito: "Key {{key_id}}:{{key_secret}}" e instrucao de
//   montagem, nao segredo - o valor entra na chamada, vindo do cofre. Basta o
//   texto conter "{{" para passar.
//
// 'password' FICA FORA DA LISTA: a troca de senha passa por /users e o
// PocketBase guarda hash, nao texto. Bloquear ali quebraria o login do dono.
//
// CAMPOS VERIFICADOS: so os que guardam JSON livre (config, requisicao).
onRecordUpdate((e) => {
  const JSON_LIVRES = ['config', 'requisicao']

  const NOMES = [
    'key_id',
    'key_secret',
    'api_key',
    'apikey',
    'apikey',
    'secret',
    'senha',
    'authorization',
    'bearer',
    'chave_api',
    'chave_secreta',
    'autenticacao',
    'token',
  ]

  // Formato de credencial em texto: "Key xxx:yyy", "Bearer xxx", "sk-...",
  // ou um par comprido separado por dois-pontos.
  function pareceCredencial(t) {
    const s = String(t || '').trim()
    if (s === '') return false
    if (s.indexOf('{{') >= 0) return false
    if (/^(key|bearer|token)\s+\S{8,}/i.test(s)) return true
    if (/^sk-[A-Za-z0-9_-]{8,}/.test(s)) return true
    if (/^[A-Za-z0-9_\-]{12,}:[A-Za-z0-9_\-]{12,}$/.test(s)) return true
    return false
  }

  function varre(valor, profundidade, nomeDoCampo) {
    if (profundidade > 8 || valor === null || valor === undefined) return false
    if (Array.isArray(valor)) {
      for (let i = 0; i < valor.length; i++) {
        if (varre(valor[i], profundidade + 1, nomeDoCampo)) return true
      }
      return false
    }
    if (typeof valor === 'object') {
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
        if (varre(v, profundidade + 1, k)) return true
      }
      return false
    }
    // folha: texto solto dentro de um dos campos livres
    if (typeof valor === 'string') {
      return pareceCredencial(valor)
    }
    return false
  }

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
      if (obj && varre(obj, 0, campo)) {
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
