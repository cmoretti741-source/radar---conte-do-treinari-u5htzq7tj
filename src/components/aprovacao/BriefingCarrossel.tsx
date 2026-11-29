import { useEffect, useMemo, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react'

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
  angulo?: string
  voz?: string
  fonte_noticia?: { veiculo?: string; titulo?: string; resumo?: string }
  regras?: string[]
  laminas?: Lamina[]
}

const PAPEIS = ['capa', 'contexto', 'leitura', 'consequencia', 'virada', 'assinatura', 'cta']

function contarImagens(laminas: Lamina[]) {
  return laminas.filter((l) => (l.imagem || '').indexOf('1080x') >= 0).length
}

// Briefing do carrossel: leitura E edicao. O texto de cada lamina e a cena que
// a IA de imagem recebe sao campos de trabalho do Carlos — ele precisa poder
// reescrever sem pedir para ninguem. Salvar grava na variante.
export default function BriefingCarrossel({ variante }: { variante: any }) {
  const { toast } = useToast()
  const [aberto, setAberto] = useState(false)
  const [editando, setEditando] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [gerando, setGerando] = useState(false)
  const [copiado, setCopiado] = useState('')

  const original: Briefing | null = variante?.briefing_carrossel || null
  const [rascunho, setRascunho] = useState<Briefing | null>(original)

  // Laminas que o Carlos editou a mao. Ele pediu para o sistema respeitar o que
  // ele escreveu: "Gerar cenas" nao pode apagar essas. Guardamos o numero das
  // laminas tocadas para mandar ao backend.
  const [preservar, setPreservar] = useState<number[]>([])

  // O registro pode ser atualizado por fora (aprovar, regenerar). Manter o
  // rascunho em sincronia quando nao ha edicao em andamento.
  useEffect(() => {
    if (!editando) setRascunho(original)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variante?.id, variante?.updated])

  const laminas = useMemo(() => (rascunho?.laminas || []) as Lamina[], [rascunho])

  if (!rascunho || laminas.length === 0) return null

  function mudar(indice: number, campo: keyof Lamina, valor: any) {
    setRascunho((b) => {
      if (!b) return b
      const ls = [...(b.laminas || [])]
      ls[indice] = { ...ls[indice], [campo]: valor }
      return { ...b, laminas: ls }
    })
    // Marca a lamina como escrita por ele. E isto que a geracao vai respeitar.
    const n = laminas[indice]?.n
    if (typeof n === 'number') {
      setPreservar((p) => (p.indexOf(n) >= 0 ? p : [...p, n]))
    }
  }

  function trocarTipo(indice: number, tipografico: boolean) {
    const atual = laminas[indice]
    if (tipografico) {
      mudar(indice, 'imagem', 'tipografico: frase de impacto sobre fundo solido')
    } else if ((atual.imagem || '').indexOf('1080x') < 0) {
      mudar(
        indice,
        'imagem',
        'Corredor de galpao industrial com estrutura metalica ao fundo. Luz industrial fria, sem sol direto. Plano medio, camera na altura do olho. Sem pessoas, sem logo, sem texto. 1080x1350.',
      )
    }
  }

  function adicionar() {
    setRascunho((b) => {
      if (!b) return b
      const ls = [...(b.laminas || [])]
      const n = ls.length + 1
      ls.push({
        n,
        papel: 'leitura',
        texto: '',
        imagem: 'tipografico: frase de impacto sobre fundo solido',
        instrucao: 'Uma ideia por lamina.',
      })
      return { ...b, laminas: ls.map((l, i) => ({ ...l, n: i + 1 })) }
    })
  }

  function remover(indice: number) {
    setRascunho((b) => {
      if (!b) return b
      const ls = (b.laminas || []).filter((_, i) => i !== indice)
      return { ...b, laminas: ls.map((l, i) => ({ ...l, n: i + 1 })) }
    })
  }

  function mover(indice: number, dir: -1 | 1) {
    setRascunho((b) => {
      if (!b) return b
      const ls = [...(b.laminas || [])]
      const alvo = indice + dir
      if (alvo < 0 || alvo >= ls.length) return b
      const tmp = ls[indice]
      ls[indice] = ls[alvo]
      ls[alvo] = tmp
      return { ...b, laminas: ls.map((l, i) => ({ ...l, n: i + 1 })) }
    })
  }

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
      toast({
        title: 'Não consegui copiar',
        description: 'Selecione o texto na tela e copie manualmente.',
      })
    }
  }

  async function salvar() {
    if (!rascunho) return
    setSalvando(true)
    try {
      const atualizado = {
        ...rascunho,
        total_laminas: rascunho.laminas?.length || 0,
        imagens_a_gerar: contarImagens(rascunho.laminas || []),
      }
      await pb.collection('variantes').update(variante.id, {
        briefing_carrossel: atualizado,
      })
      setRascunho(atualizado)
      setEditando(false)
      toast({ title: 'Briefing salvo', description: 'As alterações ficaram gravadas.' })
    } catch {
      toast({ title: 'Não consegui salvar', description: 'Tente de novo.' })
    } finally {
      setSalvando(false)
    }
  }

  // Cena pronta, objeto e lugar concretos, sem repetir a manchete.
  async function gerarCenas() {
    setGerando(true)
    try {
      // Manda as laminas que ele escreveu, para o backend devolver intactas.
      const laminasPreservadas = (rascunho?.laminas || [])
        .filter((l) => preservar.indexOf(l.n) >= 0)
        .map((l) => ({
          n: l.n,
          papel: l.papel,
          texto: l.texto,
          imagem: l.imagem,
          instrucao: l.instrucao,
        }))

      const r: any = await pb.send('/backend/v1/briefing/gerar', {
        method: 'POST',
        body: { variante: variante.id, preservar: laminasPreservadas },
      })
      if (r?.briefing) setRascunho(r.briefing)
      toast({
        title: 'Cenas geradas',
        description:
          laminasPreservadas.length > 0
            ? `${laminasPreservadas.length} lâmina(s) que você escreveu foram mantidas.`
            : 'Confira e ajuste o que quiser antes de aprovar.',
      })
    } catch {
      toast({
        title: 'Não consegui gerar',
        description: 'A geração usa crédito de IA e pode estar indisponível.',
      })
    } finally {
      setGerando(false)
    }
  }

  function cancelar() {
    setRascunho(original)
    setEditando(false)
  }

  const totalImagens = contarImagens(laminas)

  return (
    <div className="rounded-lg border bg-secondary/60">
      <div className="flex items-center gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => setAberto((a) => !a)}
          className="flex-1 flex items-center gap-2 text-left"
        >
          {aberto ? (
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          )}
          <span className="text-xs font-medium text-primary">
            Briefing do carrossel — {laminas.length} lâminas
          </span>
          <Badge variant="outline" className="font-normal text-[10px]">
            {totalImagens} imagem(ns)
          </Badge>
          <Badge variant="outline" className="font-normal text-[10px]">
            {rascunho.proporcao || '4:5'}
          </Badge>
        </button>

        {!editando && (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2"
            onClick={() => {
              setAberto(true)
              setEditando(true)
            }}
          >
            <Pencil className="h-3.5 w-3.5 mr-1" /> Editar
          </Button>
        )}
      </div>

      {aberto && (
        <div className="px-3 pb-3 space-y-3">
          <p className="text-[11px] text-muted-foreground leading-snug">
            A IA de imagem gera <strong>só a cena</strong>. O texto de cada lâmina entra na
            diagramação. Tudo aqui é editável.
          </p>

          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => copiar(soCenas, 'cenas')}
              disabled={!soCenas || editando}
            >
              {copiado === 'cenas' ? (
                <>
                  <Check className="h-3.5 w-3.5 mr-1" /> Copiado
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 mr-1" /> Copiar cenas
                </>
              )}
            </Button>

            <Button variant="outline" size="sm" onClick={gerarCenas} disabled={gerando || editando}>
              {gerando ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> Gerando…
                </>
              ) : (
                <>
                  <RefreshCw className="h-3.5 w-3.5 mr-1" /> Gerar cenas
                </>
              )}
            </Button>
          </div>

          <Separator />

          <div className="space-y-2.5">
            {laminas.map((l, i) => {
              const temCena = (l.imagem || '').indexOf('1080x') >= 0
              return (
                <div key={i} className="rounded border bg-white p-2 space-y-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Badge className="font-normal text-[10px] px-1.5 py-0">{l.n}</Badge>

                    {editando ? (
                      <select
                        value={l.papel}
                        onChange={(e) => mudar(i, 'papel', e.target.value)}
                        className="text-[10px] uppercase tracking-wide border rounded px-1 py-0.5 bg-white"
                      >
                        {PAPEIS.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                        {l.papel}
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => editando && trocarTipo(i, temCena)}
                      disabled={!editando}
                      className={`text-[10px] px-1.5 py-0 rounded ${
                        temCena
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'
                          : 'bg-muted text-muted-foreground'
                      } ${editando ? 'underline cursor-pointer' : ''}`}
                    >
                      {temCena ? 'gera imagem' : 'tipográfico'}
                    </button>

                    {preservar.indexOf(l.n) >= 0 && (
                      <span className="text-[10px] px-1.5 py-0 rounded bg-violet-100 text-violet-800">
                        seu texto
                      </span>
                    )}

                    {editando && (
                      <div className="ml-auto flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => mover(i, -1)}
                          className="text-[10px] text-muted-foreground px-1"
                          title="Subir"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          onClick={() => mover(i, 1)}
                          className="text-[10px] text-muted-foreground px-1"
                          title="Descer"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={() => remover(i)}
                          className="text-[10px] text-red-600 px-1"
                          title="Remover lâmina"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="text-[9px] uppercase tracking-wide text-muted-foreground mb-0.5">
                      Texto na lâmina
                    </div>
                    {editando ? (
                      <Textarea
                        value={l.texto}
                        onChange={(e) => mudar(i, 'texto', e.target.value)}
                        className="min-h-[60px] text-xs leading-snug"
                        placeholder="O texto que vai diagramado nesta lâmina"
                      />
                    ) : (
                      <p className="text-xs text-foreground leading-snug">{l.texto}</p>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-0.5">
                      <div className="text-[9px] uppercase tracking-wide text-muted-foreground">
                        Cena para a IA
                      </div>
                      {!editando && temCena && (
                        <button
                          type="button"
                          onClick={() => copiar(l.imagem, String(i))}
                          className="text-[10px] text-muted-foreground underline"
                        >
                          {copiado === String(i) ? 'copiado' : 'copiar'}
                        </button>
                      )}
                    </div>
                    {editando ? (
                      <Textarea
                        value={l.imagem}
                        onChange={(e) => mudar(i, 'imagem', e.target.value)}
                        className="min-h-[70px] text-[11px] leading-snug"
                        placeholder="Objeto concreto + lugar + luz + enquadramento + o que NÃO aparece"
                      />
                    ) : (
                      <p className="text-[11px] text-muted-foreground leading-snug">{l.imagem}</p>
                    )}
                  </div>

                  <div>
                    <div className="text-[9px] uppercase tracking-wide text-muted-foreground mb-0.5">
                      Instrução
                    </div>
                    {editando ? (
                      <Input
                        value={l.instrucao}
                        onChange={(e) => mudar(i, 'instrucao', e.target.value)}
                        className="h-8 text-[11px]"
                        placeholder="Regra ou cuidado desta lâmina"
                      />
                    ) : (
                      l.instrucao && (
                        <p className="text-[10px] text-brand-foreground bg-brand/10 border border-brand/30 rounded px-1.5 py-1 leading-snug">
                          {l.instrucao}
                        </p>
                      )
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {editando && (
            <>
              <Button variant="outline" size="sm" className="w-full" onClick={adicionar}>
                <Plus className="h-3.5 w-3.5 mr-1" /> Adicionar lâmina
              </Button>

              <Separator />

              <div className="flex gap-2">
                <Button size="sm" className="flex-1" onClick={salvar} disabled={salvando}>
                  {salvando ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> Salvando…
                    </>
                  ) : (
                    <>
                      <Check className="h-3.5 w-3.5 mr-1" /> Salvar briefing
                    </>
                  )}
                </Button>
                <Button size="sm" variant="outline" onClick={cancelar} disabled={salvando}>
                  <X className="h-3.5 w-3.5 mr-1" /> Cancelar
                </Button>
              </div>
            </>
          )}

          {!editando && rascunho.regras && rascunho.regras.length > 0 && (
            <div className="space-y-1">
              <div className="text-[9px] uppercase tracking-wide text-muted-foreground">
                Regras que não podem ser quebradas
              </div>
              {rascunho.regras.map((r, i) => (
                <p key={i} className="text-[10px] text-muted-foreground leading-snug">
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
