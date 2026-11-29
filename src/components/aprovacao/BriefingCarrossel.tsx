import { useMemo, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { useToast } from '@/hooks/use-toast'
import { Check, ChevronDown, ChevronRight, Copy } from 'lucide-react'

type Lamina = {
  n: number
  papel: string
  texto: string
  imagem: string
  instrucao: string
}

type Briefing = {
  formato?: string
  proporcao?: string
  total_laminas?: number
  imagens_a_gerar?: number
  cor_base?: string
  fonte_noticia?: { veiculo?: string; titulo?: string; resumo?: string }
  regras?: string[]
  laminas?: Lamina[]
}

// O briefing do carrossel tem que virar algo que o Carlos copia e leva para a
// ferramenta de imagem. Entao: bloco por lamina, com separacao clara entre o
// TEXTO (que entra na diagramacao) e a CENA (que a IA gera).
export default function BriefingCarrossel({ variante }: { variante: any }) {
  const { toast } = useToast()
  const [aberto, setAberto] = useState(false)
  const [copiado, setCopiado] = useState('')

  const b: Briefing | null = variante?.briefing_carrossel || null
  const laminas = useMemo(() => (b?.laminas || []) as Lamina[], [b])

  if (!b || laminas.length === 0) return null

  // Texto puro para colar na ferramenta: so as cenas, porque o texto do slide
  // vai na diagramacao, nao na IA de imagem.
  const soCenas = laminas
    .filter((l) => (l.imagem || '').indexOf('1080x') >= 0)
    .map((l) => `SLIDE ${l.n} (${l.papel}): ${l.imagem}`)
    .join('\n\n')

  async function copiar(texto: string, chave: string) {
    try {
      await navigator.clipboard.writeText(texto)
      setCopiado(chave)
      setTimeout(() => setCopiado(''), 2000)
    } catch {
      toast({ title: 'Não consegui copiar', description: 'Selecione o texto e copie manualmente.' })
    }
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/60">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        className="w-full flex items-center gap-2 px-3 py-2 text-left"
      >
        {aberto ? (
          <ChevronDown className="h-4 w-4 text-slate-500" />
        ) : (
          <ChevronRight className="h-4 w-4 text-slate-500" />
        )}
        <span className="text-xs font-medium text-slate-700">
          Briefing do carrossel — {laminas.length} lâminas
        </span>
        <Badge variant="outline" className="font-normal text-[10px]">
          {b.imagens_a_gerar || 0} imagem(ns) a gerar
        </Badge>
        <Badge variant="outline" className="font-normal text-[10px]">
          {b.proporcao || '4:5'}
        </Badge>
      </button>

      {aberto && (
        <div className="px-3 pb-3 space-y-3">
          <p className="text-[11px] text-slate-600 leading-snug">
            A IA de imagem gera <strong>só a cena</strong>. O texto de cada lâmina entra na
            diagramação — texto gerado por IA vem com erro e letra deformada.
          </p>

          {soCenas && (
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => copiar(soCenas, 'cenas')}
            >
              {copiado === 'cenas' ? (
                <>
                  <Check className="h-3.5 w-3.5 mr-1" /> Copiado
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 mr-1" /> Copiar só as cenas
                </>
              )}
            </Button>
          )}

          <Separator />

          <div className="space-y-2.5">
            {laminas.map((l) => {
              const temCena = (l.imagem || '').indexOf('1080x') >= 0
              return (
                <div key={l.n} className="rounded border bg-white p-2 space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <Badge className="font-normal text-[10px] px-1.5 py-0">{l.n}</Badge>
                    <span className="text-[10px] uppercase tracking-wide text-slate-500">
                      {l.papel}
                    </span>
                    <span
                      className={`text-[10px] px-1.5 py-0 rounded ${
                        temCena ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {temCena ? 'gera imagem' : 'tipográfico'}
                    </span>
                  </div>

                  <div>
                    <div className="text-[9px] uppercase tracking-wide text-slate-400">
                      Texto na lâmina
                    </div>
                    <p className="text-xs text-slate-800 leading-snug">{l.texto}</p>
                  </div>

                  {temCena && (
                    <div>
                      <div className="flex items-center justify-between">
                        <div className="text-[9px] uppercase tracking-wide text-slate-400">
                          Cena para a IA
                        </div>
                        <button
                          type="button"
                          onClick={() => copiar(l.imagem, String(l.n))}
                          className="text-[10px] text-slate-500 underline"
                        >
                          {copiado === String(l.n) ? 'copiado' : 'copiar'}
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-snug">{l.imagem}</p>
                    </div>
                  )}

                  {l.instrucao && (
                    <p className="text-[10px] text-amber-800 bg-amber-50 border border-amber-100 rounded px-1.5 py-1 leading-snug">
                      {l.instrucao}
                    </p>
                  )}
                </div>
              )
            })}
          </div>

          {b.regras && b.regras.length > 0 && (
            <div className="space-y-1">
              <div className="text-[9px] uppercase tracking-wide text-slate-400">
                Regras que não podem ser quebradas
              </div>
              {b.regras.map((r, i) => (
                <p key={i} className="text-[10px] text-slate-600 leading-snug">
                  · {r}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
