// Temporaria: testa SO a funcao de casamento, para isolar o 400 do motor.
routerAdd('GET', '/backend/v1/t/casa', (e) => {
  function semAcento(s) {
    const mapa = {
      á: 'a',
      à: 'a',
      ã: 'a',
      â: 'a',
      ä: 'a',
      é: 'e',
      è: 'e',
      ê: 'e',
      ë: 'e',
      í: 'i',
      ì: 'i',
      î: 'i',
      ï: 'i',
      ó: 'o',
      ò: 'o',
      õ: 'o',
      ô: 'o',
      ö: 'o',
      ú: 'u',
      ù: 'u',
      û: 'u',
      ü: 'u',
      ç: 'c',
      ñ: 'n',
    }
    let saida = ''
    const baixo = String(s).toLowerCase()
    for (let i = 0; i < baixo.length; i++) {
      const c = baixo.charAt(i)
      saida += mapa[c] !== undefined ? mapa[c] : c
    }
    return saida
  }

  try {
    const out = []
    const t = semAcento('Aço importado amplia pressao')
    out.push({ passo: 'semAcento ok', valor: t })

    const re = new RegExp('\\b' + 'aco')
    out.push({ passo: 'regex ok', valor: re.test(t) })

    const ABREV = { ia: ['inteligencia artificial'] }
    out.push({ passo: 'objeto literal ok', valor: ABREV.ia.length })

    function variantesDaPalavra(p) {
      const v = [p]
      if (p.length > 4 && p.slice(-3) === 'oes') v.push(p.slice(0, -3) + 'ao')
      else if (p.length > 4 && p.slice(-2) === 'es') v.push(p.slice(0, -2))
      else if (p.length > 3 && p.slice(-1) === 's') v.push(p.slice(0, -1))
      const extra = ABREV[p]
      if (extra) for (let i = 0; i < extra.length; i++) v.push(extra[i])
      return v
    }
    out.push({ passo: 'variantes ok', valor: variantesDaPalavra('acos') })

    function compactar(s) {
      return semAcento(s).replace(/[^a-z0-9]/g, '')
    }
    out.push({ passo: 'compactar ok', valor: compactar('5 x 2') })

    function achaPalavra(texto, textoCompacto, palavra) {
      const alvos = variantesDaPalavra(palavra)
      for (let i = 0; i < alvos.length; i++) {
        const v = alvos[i]
        if (v.length <= 2) {
          if (new RegExp('\\b' + v + '\\b').test(texto)) return true
        } else if (new RegExp('\\b' + v.slice(0, 5)).test(texto)) {
          return true
        }
      }
      if (/[0-9]/.test(palavra)) {
        const cp = palavra.replace(/[^a-z0-9]/g, '')
        if (cp && textoCompacto.indexOf(cp) >= 0) return true
      }
      return false
    }
    out.push({ passo: 'achaPalavra ok', valor: achaPalavra(t, compactar('Aço importado'), 'aco') })

    return e.json(200, { ok: true, out: out })
  } catch (err) {
    return e.json(200, {
      ok: false,
      erro: String(err),
      pilha: err && err.stack ? String(err.stack).slice(0, 500) : '',
    })
  }
})
