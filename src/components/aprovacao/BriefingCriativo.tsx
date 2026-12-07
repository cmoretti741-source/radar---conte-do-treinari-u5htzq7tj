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
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'

type Peca = {
  n: number
  papel: string
  texto: string
  imagem: string
  instrucao: string
  gera_imagem?: boolean
  fala?: string
  duracao?: number
}

type Briefing = {
  formato?: string
  tipo?: string
  unidade?: string
  saida?: string
  proporcao?: string
  total_laminas?: number
  imagens_a_gerar?: number
  cor_base?: string
  angulo?: string
  voz?: string
  fonte_noticia?: { veiculo?: string; titulo?: string; resumo?: string }
  regras?: string[]
  laminas?: Peca[]
}

// Rótulo da unidade por tipo de criativo. É o que muda a leitura:
// "7 lâminas" num carrossel, "6 blocos" num artigo, "4 blocos" num Reel.
// Normaliza o acento antes de comparar: o backend grava "peças" com cedilha e
// a comparação direta com "pecas" caía no padrão "lâminas" — foi o que fez o
// estático aparecer como "1 lâminas".
function rotuloUnidade(b: Briefing) {
  const u = String(b.unidade || 'laminas')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
  if (u === 'blocos') return 'blocos'
  if (u === 'pecas' || u === 'peca') return 'peças'
  return 'lâminas'
}

// Uma peça não é "1 lâminas": o rótulo acompanha a contagem.
function singularDe(u: string) {
  if (u === 'blocos') return 'bloco'
  if (u === 'peças') return 'peça'
  return 'lâmina'
}

function tituloDaSecao(b: Briefing) {
  const t = b.tipo || b.formato || 'criativo'
  return `Briefing de ${t}`
}

function ehVideo(b: Briefing) {
  return (b.saida || '').indexOf('1920') >= 0
}

function ehTextoPuro(b: Briefing) {
  return (b.saida || '') === 'texto'
}

function contarImagens(pecas: Peca[]) {
  // DEFAULT DO CARLOS (09/12): toda lâmina gera imagem — inclusive a
  // tipográfica (fundo sólido + texto), exceto narração. A flag gravada manda;
  // sem ela (briefing antigo), vale o critério de conteúdo. Espelho de
  // geraImagem em src/lib/higgsfield.ts.
  return pecas.filter((l) => {
    if (typeof l.gera_imagem === 'boolean') return l.gera_imagem
    const papel = String(l.papel || '').toLowerCase()
    if (papel.indexOf('narracao') === 0 || papel.indexOf('narração') === 0) return false
    return String(l.texto || '') !== '' || String(l.imagem || '') !== ''
  }).length
}

// Briefing do criativo: leitura E edição, para qualquer tipo de criativo.
// A montagem vem do cadastro do tipo (peças, quais levam imagem, saída), então
// este componente não sabe que carrossel existe — ele sabe ler um briefing.
export default function BriefingCriativo({ variante }: { variante: any }) {
  const { toast } = useToast()
  const [aberto, setAberto] = useState(false)
  const [editando, setEditando] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [gerando, setGerando] = useState(false)
  const [copiado, setCopiado] = useState('')
  const [erro, setErro] = useState('')

  // Campo novo; o antigo fica como reserva para briefings não migrados.
  const original: Briefing | null = variante?.briefing || variante?.briefing_carrossel || null
  const [rascunho, setRascunho] = useState<Briefing | null>(original)

  // Peças que o Carlos editou à mão. "Gerar cenas" não pode apagar essas.
  const [preservar, setPreservar] = useState<number[]>([])

  useEffect(() => {
    if (!editando) setRascunho(original)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variante?.id, variante?.updated])

  const pecas = useMemo(() => (rascunho?.laminas || []) as Peca[], [rascunho])

  // Sem briefing o bloco NÃO pode desaparecer em silêncio: some sem explicar e
  // parece defeito. Mostra o estado e o botão que resolve.
  //
  // Decisão do Carlos (29/11): as instruções só são geradas por escolha dele,
  // depois de aprovar a notícia e o texto. É aqui que ele economiza IA.
  if (!rascunho || pecas.length === 0) {
    return (
      <div className="rounded-lg border border-dashed bg-secondary/40 p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-foreground">Instruções do criativo</p>
            <p className="text-[11px] text-muted-foreground leading-snug">
              Ainda não geradas. Só vale gerar depois que você aprovar o texto — assim não se gasta
              IA com o que vai ser descartado.
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="shrink-0"
            onClick={gerarCenas}
            disabled={gerando}
          >
            {gerando ? (
              <>
                <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> Gerando…
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5 mr-1" /> Gerar instruções de IA
              </>
            )}
          </Button>
        </div>
        {erro && <p className="text-[11px] text-red-700 leading-snug mt-2">{erro}</p>}
      </div>
    )
  }

  const unidade = rotuloUnidade(rascunho)
  const video = ehVideo(rascunho)
  const textoPuro = ehTextoPuro(rascunho)

  function mudar(indice: number, campo: keyof Peca, valor: any) {
    setRascunho((b) => {
      if (!b) return b
      const ls = [...(b.laminas || [])]
      ls[indice] = { ...ls[indice], [campo]: valor }
      return { ...b, laminas: ls }
    })
    const n = pecas[indice]?.n
    if (typeof n === 'number') {
      setPreservar((p) => (p.indexOf(n) >= 0 ? p : [...p, n]))
    }
  }

  function trocarTipo(indice: number, tipografico: boolean) {
    // A troca de tipo muda a CENA, não a flag "gera imagem": com o default do
    // Carlos (09/12), tipográfica também gera — só muda o prompt (fundo liso).
    if (tipografico) {
      mudar(indice, 'imagem', 'tipografico: frase de impacto sobre fundo solido')
    } else if ((pecas[indice].imagem || '').indexOf('tipografico') !== 0) {
      mudar(
        indice,
        'imagem',
        'Corredor de galpao industrial com estrutura metalica ao fundo. Luz industrial fria, sem sol direto. Plano medio, camera na altura do olho. Sem pessoas, sem logo, sem texto.',
      )
    }
  }

  function adicionar() {
    setRascunho((b) => {
      if (!b) return b
      const ls = [...(b.laminas || [])]
      ls.push({
        n: ls.length + 1,
        papel: 'leitura',
        texto: '',
        imagem: textoPuro ? '' : 'tipografico: frase de impacto sobre fundo solido',
        gera_imagem: !textoPuro,
        instrucao: 'Uma ideia por peça.',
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

  // Cenas para copiar: Toda lâmina que gera imagem (cena OU tipográfica) entra.
  const soCenas = pecas
    .filter((l) => contarImagens([l]) > 0)
    .map((l) => `${unidade.toUpperCase()} ${l.n} (${l.papel}): ${l.imagem || 'tipografico'}`)
    .join('\n\n')

  // Para vídeo, o que ele leva para a ferramenta é o roteiro falado.
  const soFalas = video
    ? pecas
        .map(
          (l) =>
            `BLOCO ${l.n} (${l.papel}, ${l.duracao || 8}s)\nTELA: ${l.texto}\nFALA: ${l.fala || ''}`,
        )
        .join('\n\n')
    : ''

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
      await pb.collection('variantes').update(variante.id, { briefing: atualizado })
      setRascunho(atualizado)
      setEditando(false)
      toast({ title: 'Briefing salvo', description: 'As alterações ficaram gravadas.' })
    } catch {
      toast({ title: 'Não consegui salvar', description: 'Tente de novo.' })
    } finally {
      setSalvando(false)
    }
  }

  async function gerarCenas() {
    setGerando(true)
    setErro('')
    try {
      const pecasPreservadas = (rascunho?.laminas || [])
        .filter((l) => preservar.indexOf(l.n) >= 0)
        .map((l) => ({
          n: l.n,
          papel: l.papel,
          texto: l.texto,
          imagem: l.imagem,
          instrucao: l.instrucao,
          fala: l.fala,
          duracao: l.duracao,
        }))

      const r: any = await pb.send('/backend/v1/briefing/gerar', {
        method: 'POST',
        body: { variante: variante.id, preservar: pecasPreservadas },
      })
      if (r?.briefing) setRascunho(r.briefing)
      // A IA pode ter falhado SEM derrubar a rota: o briefing sai pelo caminho
      // de reserva e o hook devolve o motivo em aviso_ia — mostrar, não calar.
      const aviso: string = String(r?.aviso_ia || '')
      if (aviso) setErro(aviso)
      toast({
        title: aviso ? 'Briefing gerado com reserva' : 'Briefing gerado',
        description: aviso
          ? aviso
          : pecasPreservadas.length > 0
            ? `${pecasPreservadas.length} ${unidade} que você escreveu foram mantidas.`
            : 'Confira e ajuste o que quiser antes de aprovar.',
      })
    } catch (err: any) {
      // "Something went wrong." é a mensagem PADRÃO do SDK do PocketBase para
      // erro de rede sem corpo — era o que o Carlos via quando a geração de
      // briefing passava do prazo da conexão (duas chamadas de IA em série,
      // ~205s no log de 07/12; hoje é uma chamada só, mas se cair de novo o
      // aviso orienta em português em vez do texto cru em inglês).
      const bruta = String(err?.response?.message || err?.message || '')
      const generica = bruta === '' || bruta === 'Something went wrong.'
      const msg = generica
        ? 'A geração demorou mais do que a conexão aceita e caiu. Espere um minuto e tente de novo — se o briefing tiver sido gravado no servidor, ele aparece ao recarregar a página (sem gastar IA outra vez).'
        : bruta || 'A geração usa crédito de IA e pode estar indisponível.'
      setErro(msg)
      toast({ title: 'Não consegui gerar', description: msg })
    } finally {
      setGerando(false)
    }
  }

  function cancelar() {
    setRascunho(original)
    setEditando(false)
  }

  const totalImagens = contarImagens(pecas)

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
            {tituloDaSecao(rascunho)} — {pecas.length}{' '}
            {pecas.length === 1 ? singularDe(unidade) : unidade}
          </span>
          {!textoPuro && (
            <Badge variant="outline" className="font-normal text-[10px]">
              {totalImagens} imagem(ns)
            </Badge>
          )}
          <Badge variant="outline" className="font-normal text-[10px]">
            {rascunho.saida || rascunho.proporcao || '4:5'}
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
            {textoPuro ? (
              <>
                Artigo é só texto: cada bloco é um parágrafo com função própria. Tudo aqui é
                editável.
              </>
            ) : (
              <>
                A IA de imagem gera <strong>a lâmina inteira</strong>: cena, texto exato entre
                aspas, tipografia e posição. Tudo aqui é editável.
              </>
            )}
          </p>

          <div className="grid grid-cols-2 gap-2">
            {!textoPuro && (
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
            )}

            {video && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => copiar(soFalas, 'falas')}
                disabled={!soFalas || editando}
              >
                {copiado === 'falas' ? (
                  <>
                    <Check className="h-3.5 w-3.5 mr-1" /> Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 mr-1" /> Copiar roteiro
                  </>
                )}
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={gerarCenas}
              disabled={gerando || editando}
              className={textoPuro ? 'col-span-2' : ''}
            >
              {gerando ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> Gerando…
                </>
              ) : (
                <>
                  <RefreshCw className="h-3.5 w-3.5 mr-1" />
                  {textoPuro ? 'Gerar estrutura' : 'Gerar cenas'}
                </>
              )}
            </Button>
          </div>

          <Separator />

          <div className="space-y-2.5">
            {pecas.map((l, i) => {
              // "Tem cena" = a imagem descreve cena fotográfica. "Gera" = a
              // lâmina vai para o Higgsfield (default do Carlos: todas, a
              // tipográfica inclusive — ver contarImagens).
              const temCena = (() => {
                const img = String(l.imagem || '')
                return img !== '' && img.indexOf('tipografico') !== 0
              })()
              const gera = contarImagens([l]) > 0
              return (
                <div key={i} className="rounded border bg-white p-2 space-y-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Badge className="font-normal text-[10px] px-1.5 py-0">{l.n}</Badge>

                    {editando ? (
                      <Input
                        value={l.papel}
                        onChange={(e) => mudar(i, 'papel', e.target.value)}
                        className="h-6 w-28 text-[10px] uppercase tracking-wide px-1"
                      />
                    ) : (
                      <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                        {l.papel}
                      </span>
                    )}

                    {video && l.duracao !== undefined && (
                      <span className="text-[10px] px-1.5 py-0 rounded bg-sky-100 text-sky-800">
                        {l.duracao}s
                      </span>
                    )}

                    {!textoPuro && (
                      <button
                        type="button"
                        onClick={() => editando && mudar(i, 'gera_imagem', !gera)}
                        disabled={!editando}
                        className={`text-[10px] px-1.5 py-0 rounded ${
                          gera
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'
                            : 'bg-muted text-muted-foreground'
                        } ${editando ? 'underline cursor-pointer' : ''}`}
                      >
                        {gera
                          ? temCena
                            ? 'gera imagem (cena)'
                            : 'gera imagem (tipográfica)'
                          : 'não gera imagem'}
                      </button>
                    )}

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
                          title="Remover"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  {video && (
                    <div>
                      <div className="text-[9px] uppercase tracking-wide text-muted-foreground mb-0.5">
                        Fala (o que ele diz)
                      </div>
                      {editando ? (
                        <Textarea
                          value={l.fala || ''}
                          onChange={(e) => mudar(i, 'fala', e.target.value)}
                          className="min-h-[70px] text-xs leading-snug"
                          placeholder="O que é dito neste bloco"
                        />
                      ) : (
                        <p className="text-xs text-foreground leading-snug">{l.fala}</p>
                      )}
                    </div>
                  )}

                  <div>
                    <div className="text-[9px] uppercase tracking-wide text-muted-foreground mb-0.5">
                      {video
                        ? 'Tela (até 8 palavras)'
                        : textoPuro
                          ? 'Texto do bloco'
                          : `Texto na ${unidade.slice(0, -1)}`}
                    </div>
                    {editando ? (
                      <Textarea
                        value={l.texto}
                        onChange={(e) => mudar(i, 'texto', e.target.value)}
                        className="min-h-[60px] text-xs leading-snug"
                        placeholder={
                          video ? 'O que aparece na tela' : 'O texto que vai escrito nesta lâmina'
                        }
                      />
                    ) : (
                      <p className="text-xs text-foreground leading-snug">{l.texto}</p>
                    )}
                  </div>

                  {!textoPuro && (
                    <div>
                      <div className="flex items-center justify-between mb-0.5">
                        <div className="text-[9px] uppercase tracking-wide text-muted-foreground">
                          Cena para a IA
                        </div>
                        {!editando && gera && (
                          <button
                            type="button"
                            onClick={() =>
                              copiar(
                                temCena ? l.imagem : 'Fundo liso, texto grande e legível',
                                String(i),
                              )
                            }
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
                          placeholder="Cena vertical 4:5: objeto concreto + lugar + luz + enquadramento + o que NÃO aparece"
                        />
                      ) : (
                        <p className="text-[11px] text-muted-foreground leading-snug">{l.imagem}</p>
                      )}
                    </div>
                  )}

                  <div>
                    <div className="text-[9px] uppercase tracking-wide text-muted-foreground mb-0.5">
                      Instrução
                    </div>
                    {editando ? (
                      <Input
                        value={l.instrucao}
                        onChange={(e) => mudar(i, 'instrucao', e.target.value)}
                        className="h-8 text-[11px]"
                        placeholder="Regra ou cuidado desta peça"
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
                <Plus className="h-3.5 w-3.5 mr-1" /> Adicionar {unidade.slice(0, -1)}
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
