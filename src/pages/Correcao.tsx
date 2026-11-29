import { useEffect, useMemo, useState } from 'react'
import pb, { type Variante } from '@/lib/pocketbase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

type Linha = { id: string; texto: string; original: string; status: string; criticidade: string }

// Distancia simples por palavras: quantas palavras do texto final nao estavam no gerado.
function palavrasDiferentes(gerado: string, final: string): { qtd: number; total: number } {
  const norm = (t: string) =>
    t
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter(Boolean)
  const a = norm(gerado)
  const b = norm(final)
  if (a.length === 0) return { qtd: b.length, total: b.length }
  const setA = new Set(a)
  let diferentes = 0
  b.forEach((p) => {
    if (!setA.has(p)) diferentes++
  })
  return { qtd: diferentes, total: b.length }
}

export default function Correcao() {
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    ;(async () => {
      try {
        // Sem sort no servidor: aprovado_em e NULL em variante descartada, e
        // ordenar por campo vazio derruba a consulta (400). Ordena aqui.
        const l = await pb.collection('variantes').getFullList<Variante>({
          filter: 'status != "rascunho"',
        })
        l.sort((a: any, b: any) =>
          String(b.aprovado_em || b.created).localeCompare(String(a.aprovado_em || a.created)),
        )
        setLinhas(
          l.map((v) => ({
            id: v.id,
            texto: v.texto || '',
            original: v.texto_gerado_original || '',
            status: v.status,
            criticidade: v.criticidade || '',
          })),
        )
      } finally {
        setCarregando(false)
      }
    })()
  }, [])

  const resumo = useMemo(() => {
    const comOriginal = linhas.filter((l) => l.original)
    let palavrasTotais = 0
    let palavrasTrocadas = 0
    let editados = 0
    comOriginal.forEach((l) => {
      const d = palavrasDiferentes(l.original, l.texto)
      palavrasTotais += d.total
      palavrasTrocadas += d.qtd
      if (d.qtd > 0) editados++
    })

    const taxa = palavrasTotais > 0 ? (palavrasTrocadas / palavrasTotais) * 100 : 0
    const aproveitamento = comOriginal.length > 0 ? 100 - taxa : 0
    const graves = linhas.filter((l) => l.criticidade === 'grave' || l.criticidade === 'gravissimo')
    const gravissimos = linhas.filter((l) => l.criticidade === 'gravissimo')

    return {
      total: comOriginal.length,
      editados,
      taxa,
      aproveitamento,
      graves,
      gravissimos,
    }
  }, [linhas])

  function rotuloTaxa() {
    if (resumo.total === 0) return 'ainda sem dado'
    if (resumo.taxa <= 5) return 'a geração está acertando'
    if (resumo.taxa <= 15) return 'corrige com pouca frequência'
    if (resumo.taxa <= 30) return 'corrige com frequência'
    return 'está corrigindo quase tudo'
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Score de correção</h2>
        <p className="text-sm text-slate-600">
          Quanto você precisou mexer no texto antes de aprovar. É informação para você decidir
          quando soltar no automático, não uma trava.
        </p>
      </div>

      {carregando && <p className="text-sm text-slate-500">Carregando…</p>}

      {!carregando && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-slate-600">
                Aproveitamento do texto gerado
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-semibold">
                {resumo.total === 0 ? '—' : `${resumo.aproveitamento.toFixed(0)}%`}
              </div>
              <p className="text-xs text-slate-500 mt-1">{rotuloTaxa()}</p>
              <p className="text-xs text-slate-400 mt-2">
                {resumo.total === 0
                  ? 'Nenhum texto com par gerado/aprovado para comparar.'
                  : `${resumo.editados} de ${resumo.total} textos foram editados antes de aprovar`}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-slate-600">
                Erro gravíssimo no período
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-semibold">
                {resumo.gravissimos.length > 0 ? resumo.gravissimos.length : '0'}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {resumo.gravissimos.length > 0
                  ? 'tem erro que trava o automático'
                  : 'nenhum erro que custe processo'}
              </p>
              <p className="text-xs text-slate-400 mt-2">
                Taxa baixa com um gravíssimo é o pior cenário, não o melhor.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-slate-600">Gravidade</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex items-center gap-2 text-sm">
                <Badge variant="outline" className="font-normal">
                  grave ou gravíssimo
                </Badge>
                <span>{resumo.graves.length}</span>
              </div>
              <p className="text-xs text-slate-400">
                O sistema classifica banal e leve sozinho. Grave e gravíssimo só você marca.
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {!carregando && resumo.total === 0 && (
        <Card>
          <CardContent className="py-8 text-sm text-slate-600 space-y-1">
            <p className="font-medium text-slate-800">Ainda não há o que medir.</p>
            <p>
              O score aparece depois que você aprovar alguns textos e o sistema tiver o par "gerado"
              e "aprovado" para comparar.
            </p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="py-4 text-xs text-slate-500 space-y-1">
          <p className="font-medium text-slate-700">Como isso vira automático</p>
          <p>
            Você decide, não o sistema. Eu mostro a taxa de correção e a gravidade dos erros; quando
            você achar que a régua está boa, me diz e eu solto. Dá para voltar atrás a qualquer
            momento.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
