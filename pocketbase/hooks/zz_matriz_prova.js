// PROVA TEMPORÁRIA — diagnóstico da matriz provedor × ação (07/12). Será apagada.
routerAdd('GET', '/backend/v1/teste/matriz_prova', (e) => {
  const out = { acoes: [], provedores: [], linhas: [] }
  try {
    const a = $app.findRecordsByFilter('acoes_midia', '', '', 50, 0)
    for (let i = 0; i < a.length; i++)
      out.acoes.push({ id: a[i].id, chave: a[i].getString('chave'), nome: a[i].getString('nome') })
  } catch (err) {
    out.erroAcoes = String(err)
  }
  try {
    const p = $app.findRecordsByFilter('provedores', '', '', 50, 0)
    for (let i = 0; i < p.length; i++)
      out.provedores.push({
        id: p[i].id,
        nome: p[i].getString('nome'),
        ativo: p[i].getBool('ativo'),
        nivel: p[i].getString('nivel'),
      })
  } catch (err) {
    out.erroProvedores = String(err)
  }
  try {
    const l = $app.findRecordsByFilter('provedor_acao', '', '', 50, 0)
    for (let i = 0; i < l.length; i++)
      out.linhas.push({
        provedor: l[i].getString('provedor'),
        acao: l[i].getString('acao'),
        suporta: l[i].getBool('suporta'),
        modelo: l[i].getString('modelo_padrao'),
      })
  } catch (err) {
    out.erroLinhas = String(err)
  }
  return e.json(200, out)
})
