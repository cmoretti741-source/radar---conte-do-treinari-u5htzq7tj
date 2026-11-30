// Corrige o midia_por_papel dos seis tipos.
//
// A migration 0043 rodou mas não gravou: dentro da migration o JSONField
// também volta como ARRAY DE BYTES (chaves 0,1,2...), então
// Object.keys(atual).length dava 5 e o código concluía "já preenchido".
// Aqui a leitura é por JSON.parse(String(...)), que devolve o objeto.
migrate(
  (app) => {
    const MAPA = {
      carrossel: {
        capa: 'imagem_cena',
        contexto: 'imagem_cena',
        leitura: '',
        consequencia: 'imagem_cena',
        virada: '',
        assinatura: '',
        cta: '',
      },
      estatico: { capa: 'imagem_cena' },
      Artigo: {
        titulo: '',
        subtitulo: '',
        contexto: '',
        leitura: '',
        mecanismo: '',
        contraponto: '',
        fecho: '',
      },
      Reels: {
        gancho: 'video_cena',
        problema: 'video_cena',
        virada: '',
        fechamento: '',
      },
      'filme 3s + carrossel': {
        filme: 'video_cena',
        capa: 'imagem_cena',
        contexto: '',
        leitura: '',
        consequencia: 'imagem_cena',
        virada: '',
        assinatura: '',
        cta: '',
      },
      'outdoor com voz': { frase: 'imagem_cena', narracao: 'narracao' },
    }

    function lerObjeto(valor) {
      if (valor === null || valor === undefined || valor === '') return null
      try {
        const o = JSON.parse(String(valor))
        return o && typeof o === 'object' ? o : null
      } catch (_) {
        return null
      }
    }

    const todos = app.findRecordsByFilter('tipos_criativo', '', '', 500, 0)
    for (let i = 0; i < todos.length; i++) {
      const rec = todos[i]
      const nome = rec.getString('nome')
      if (MAPA[nome] === undefined) continue

      const atual = lerObjeto(rec.get('midia_por_papel'))
      // Só preenche se está vazio: não sobrescreve o que o Carlos editou.
      if (atual && Object.keys(atual).length > 0) continue

      // Só grava as chaves que este tipo realmente tem como papel.
      const papeis = String(rec.getString('papeis') || '')
        .split(',')
        .map(function (p) {
          return p.trim()
        })
        .filter(function (p) {
          return p.length > 0
        })

      const final = {}
      for (let j = 0; j < papeis.length; j++) {
        const papel = papeis[j]
        final[papel] = MAPA[nome][papel] !== undefined ? MAPA[nome][papel] : ''
      }

      rec.set('midia_por_papel', final)
      app.save(rec)
    }
  },
  (app) => {
    // Dado de configuração: reverter não apaga o que o usuário escreveu.
  },
)
