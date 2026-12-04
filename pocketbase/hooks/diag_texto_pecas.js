// Diagnostico do TEXTO das pecas: mostra o que a Skill manda, o que a IA de
// distribuicao devolveu e o que ficou gravado no briefing.
//
// Por que existe: as 6 pecas do carrossel de supermercados sairam com 60
// caracteres EXATOS cada, cortadas no meio da palavra. Preciso separar tres
// causas possiveis antes de corrigir: (a) a Skill manda cortar, (b) a IA de
// distribuicao corta, (c) o codigo corta depois.
routerAdd('POST', '/backend/v1/diag/texto_pecas', (e) => {
  const corpo = e.requestInfo().body || {}
  const esperada = String($secrets.get('TESTE_KEY') || '')
  if (esperada === '' || String(corpo.chave || '') !== esperada) {
    return e.json(401, { ok: false, erro: 'chave invalida' })
  }

  const varianteId = String(corpo.variante || '')
  if (varianteId === '') return e.badRequestError('Informe a variante.')

  function comoObjeto(valor) {
    if (valor === null || valor === undefined || valor === '') return null
    try {
      const o = JSON.parse(String(valor))
      return o && typeof o === 'object' ? o : null
    } catch (_) {
      return null
    }
  }

  let variante
  try {
    variante = $app.findRecordById('variantes', varianteId)
  } catch (_) {
    return e.notFoundError('Variante não encontrada.')
  }

  // 1) Skill do tipo
  let skill = ''
  let papeis = ''
  let tipoNome = ''
  const tipoId = variante.getString('tipo_criativo')
  if (tipoId !== '') {
    try {
      const t = $app.findRecordById('tipos_criativo', tipoId)
      skill = String(t.getString('skill') || '')
      papeis = String(t.getString('papeis') || '')
      tipoNome = String(t.getString('nome') || '')
    } catch (_) {}
  }

  // 2) Texto aprovado da variante
  const texto = String(variante.getString('texto') || '')
  const paragrafos = texto
    .split(/\n+/)
    .map(function (p) {
      return p.trim()
    })
    .filter(function (p) {
      return p.length > 0
    })

  // 3) Briefing gravado
  const briefing = comoObjeto(variante.get('briefing'))
  const pecas = (briefing && briefing.laminas) || []

  // 4) Procura na skill qual limite ela manda para cada papel
  const linhasSkill = skill.split('\n').filter(function (l) {
    return /\d+\s*(caracter|palavra|char)/i.test(l) || /limite/i.test(l)
  })

  return e.json(200, {
    ok: true,
    variante: varianteId,
    tipo: tipoNome,
    papeis: papeis,
    skill_chars: skill.length,
    skill_limites: linhasSkill.slice(0, 20),
    texto_aprovado: {
      chars: texto.length,
      paragrafos: paragrafos.map(function (p, i) {
        return { n: i + 1, chars: p.length, inicio: p.substring(0, 70) }
      }),
    },
    pecas_gravadas: pecas.map(function (p) {
      const t = String(p.texto || '')
      return {
        n: p.n,
        papel: p.papel,
        chars: t.length,
        termina_com_espaco: /\s$/.test(t),
        ultima_palavra_inteira: (function () {
          const ult = String(p.texto_completo_original || '').length
          return t.length === 60 ? 'CORTADO EM 60' : 'ok'
        })(),
        texto: t,
      }
    }),
  })
})
