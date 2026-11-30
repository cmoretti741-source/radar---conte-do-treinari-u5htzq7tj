import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import pb, { FORMATO_LABEL } from '@/lib/pocketbase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Checkbox } from '@/components/ui/checkbox'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import {
  AlertTriangle,
  CheckCircle2,
  FolderOpen,
  HardDriveDownload,
  Loader2,
  Play,
  RefreshCw,
  Upload,
  XCircle,
} from 'lucide-react'
import {
  linkPasta,
  statusDrive,
  conectarDrive,
  entregarCriativo,
  nomeArquivoPeca,
  type ArquivoCriativo,
} from '@/lib/drive'

type Item = {
  variante: string
  gancho?: string
  formato?: string
  tipo?: string
  tipo_id?: string
  saida?: string
  tem_briefing?: boolean
  ja_no_drive?: boolean
  drive_pasta?: string
  estado?: string
  erro?: string
  pedidos?: Array<{
    papel: string
    acao: string
    acao_nome: string
    tipo_saida: string
    provedor: string
    provedor_id: string
    modelo: string
    nivel: string
    testado: string
    tem_chave: boolean
    exige_pessoa_real: boolean
  }>
  faltando?: Array<{ papel: string; acao: string; motivo: string; candidatos?: string[] }>
  avisos?: string[]
}

type Plano = {
  ok: boolean
  total: number
  itens: Item[]
  resumo: Array<{ acao: string; acao_chave: string; pecas: number; provedor: string }>
  bloqueados: number
  prontos: number
}

type VarianteLinha = {
  id: string
  gancho: string
  formato: string
  status: string
  tipo_nome: string
  canal_nome: string
  noticia_titulo: string
  veiculo: string
  tem_briefing: boolean
  drive_pasta: string
  aprovado_em: string
}

const ESTADO_ROTULO: Record<string, string> = {
  pronto_para_gerar: 'Pronto para gerar',
  sem_provedor: 'Sem provedor',
  sem_instrucoes: 'Sem instruções',
  sem_tipo: 'Sem tipo de criativo',
  nao_aprovada: 'Não aprovada',
  pendente: 'Pendente',
  preparado: 'Preparado',
  no_drive: 'No Drive',
}

export default function Gerar() {
  const { toast } = useToast()
  const [linhas, setLinhas] = useState<VarianteLinha[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erroCarga, setErroCarga] = useState('')
  const [marcadas, setMarcadas] = useState<Record<string, boolean>>({})
  const [plano, setPlano] = useState<Plano | null>(null)
  const [calculando, setCalculando] = useState(false)
  const [drive, setDrive] = useState<string>('…')
  const [gerando, setGerando] = useState(false)
  const [resultado, setResultado] = useState<any | null>(null)
  const [entregando, setEntregando] = useState<string>('')

  // filtros
  const [fCanal, setFCanal] = useState('todos')
  const [fTipo, setFTipo] = useState('todos')
  const [fBusca, setFBusca] = useState('')

  useEffect(() => {
    ;(async () => {
      try {
        setDrive(await statusDrive())
      } catch {
        setDrive('not_connected')
      }
    })()
  }, [])

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function carregar() {
    setCarregando(true)
    setErroCarga('')
    try {
      const lista = await pb.collection('variantes').getFullList({
        filter: 'status = "aprovado"',
        expand: 'noticia,canal,tipo_criativo',
        requestKey: null,
      })
      const mapa = new Map<string, VarianteLinha>()
      for (const v of lista as any[]) {
        const br = v.briefing
        const temBriefing = !!(br && br.laminas && br.laminas.length > 0)
        mapa.set(v.id, {
          id: v.id,
          gancho: v.gancho || '',
          formato: v.formato || '',
          status: v.status,
          tipo_nome: v.expand?.tipo_criativo?.nome || '',
          canal_nome: v.expand?.canal?.nome || '',
          noticia_titulo: v.expand?.noticia?.titulo || '',
          veiculo: v.expand?.noticia?.fonte || '',
          tem_briefing: temBriefing,
          drive_pasta: v.drive_pasta || '',
          aprovado_em: v.aprovado_em || '',
        })
      }
      const ordenada = Array.from(mapa.values()).sort((a, b) =>
        String(b.aprovado_em).localeCompare(String(a.aprovado_em)),
      )
      setLinhas(ordenada)
    } catch (err: any) {
      setErroCarga(err?.response?.message || err?.message || 'O servidor recusou a consulta.')
      setLinhas([])
    } finally {
      setCarregando(false)
    }
  }

  const visiveis = useMemo(() => {
    const q = fBusca.trim().toLowerCase()
    return linhas.filter((l) => {
      if (fCanal !== 'todos' && l.canal_nome !== fCanal) return false
      if (fTipo !== 'todos' && (l.tipo_nome || l.formato) !== fTipo) return false
      if (q) {
        const alvo = `${l.gancho} ${l.noticia_titulo} ${l.veiculo}`.toLowerCase()
        if (!alvo.includes(q)) return false
      }
      return true
    })
  }, [linhas, fCanal, fTipo, fBusca])

  const canais = useMemo(
    () => Array.from(new Set(linhas.map((l) => l.canal_nome).filter(Boolean))).sort(),
    [linhas],
  )
  const tipos = useMemo(() => {
    const s = new Set<string>()
    linhas.forEach((l) => s.add(l.tipo_nome || FORMATO_LABEL[l.formato] || l.formato))
    return Array.from(s).filter(Boolean).sort()
  }, [linhas])

  const selecionadas = Object.keys(marcadas).filter((k) => marcadas[k])

  function marcar(id: string, valor: boolean) {
    setMarcadas((m) => ({ ...m, [id]: valor }))
    setPlano(null)
  }

  function marcarTodasVisiveis(valor: boolean) {
    const novo = { ...marcadas }
    visiveis.forEach((l) => {
      // Já no Drive só entra com confirmação explícita (R-32): aqui não marca.
      if (valor && l.drive_pasta) return
      novo[l.id] = valor
    })
    setMarcadas(novo)
    setPlano(null)
  }

  function marcarNoticiaInteira(linha: VarianteLinha) {
    const mesmoTitulo = linha.noticia_titulo
    const novo = { ...marcadas }
    visiveis
      .filter((l) => l.noticia_titulo === mesmoTitulo && !l.drive_pasta)
      .forEach((l) => (novo[l.id] = true))
    setMarcadas(novo)
    setPlano(null)
    toast({
      title: 'Notícia marcada',
      description: 'Todas as variantes aprovadas desta notícia foram selecionadas.',
    })
  }

  async function verPlano() {
    if (selecionadas.length === 0) return
    setCalculando(true)
    try {
      const r: any = await pb.send('/backend/v1/midia/plano', {
        method: 'POST',
        body: { variantes: selecionadas },
      })
      setPlano(r)
    } catch (err: any) {
      toast({
        title: 'Não consegui montar o plano',
        description: err?.response?.message || 'O servidor devolveu erro.',
      })
    } finally {
      setCalculando(false)
    }
  }

  async function gerar() {
    if (!plano) {
      toast({ title: 'Veja o plano antes', description: 'Confira o que será gerado primeiro.' })
      return
    }
    if (plano.prontos === 0) {
      toast({ title: 'Nada pronto', description: 'Nenhum item está pronto para gerar.' })
      return
    }
    setGerando(true)
    setResultado(null)
    try {
      const r: any = await pb.send('/backend/v1/gerar/lote', {
        method: 'POST',
        body: { variantes: selecionadas },
      })
      setResultado(r)
      toast({
        title: r.ok ? 'Lote criado' : 'Não gerou',
        description: r.mensagem || `${r.preparados || 0} item(ns) preparados.`,
      })
      await carregar()
    } catch (err: any) {
      toast({
        title: 'Falhou',
        description: err?.response?.message || 'O servidor devolveu erro.',
      })
    } finally {
      setGerando(false)
    }
  }

  /**
   * Entrega o criativo no Drive.
   *
   * Nesta etapa entrega o que já existe de forma definitiva: o texto de cada
   * peça, o briefing, a ficha e o manifest. A mídia gerada (imagem/vídeo/voz)
   * entra na mesma pasta quando o adaptador do provedor estiver ligado — a
   * pasta já nasce com o lugar dela.
   *
   * Isto é o que fecha a spec (etapa 4): prova seleção, lote, pasta, arquivo e
   * manifest sem depender de provedor nenhum estar funcionando.
   */
  async function entregar(varianteId: string) {
    setEntregando(varianteId)
    try {
      const v: any = await pb.collection('variantes').getOne(varianteId, {
        expand: 'noticia,canal,tipo_criativo',
      })
      const briefing = v.briefing || {}
      const laminas: any[] = briefing.laminas || []
      if (laminas.length === 0) {
        toast({
          title: 'Sem instruções',
          description: 'Gere as instruções de IA no card de aprovação antes de entregar.',
        })
        return
      }

      const tipoNome = v.expand?.tipo_criativo?.nome || briefing.tipo || v.formato || 'criativo'
      const canalNome = v.expand?.canal?.nome || 'canal'
      const gancho = v.gancho || ''
      const quando = new Date()

      // Monta as peças de texto a partir do briefing. O texto é a espinha da
      // peça; a imagem entra por cima quando houver provedor.
      const pecas: ArquivoCriativo[] = laminas.map((l: any, i: number) => {
        const n = i + 1
        const ext = 'txt'
        const nome = nomeArquivoPeca({
          quando,
          tipo: tipoNome,
          canal: canalNome,
          gancho,
          n,
          ext,
        })
        const linhas: string[] = [`PEÇA ${n} — ${l.papel || ''}`, '', String(l.texto || '')]
        if (l.fala) {
          linhas.push('', 'FALA', String(l.fala))
        }
        if (l.duracao) {
          linhas.push('', `DURAÇÃO: ${l.duracao}s`)
        }
        if (l.imagem) {
          linhas.push('', 'MÍDIA PREVISTA', String(l.imagem))
        }
        if (l.instrucao) {
          linhas.push('', 'INSTRUÇÃO', String(l.instrucao))
        }
        return { nome, mime: 'text/plain', conteudo: linhas.join('\n') }
      })

      const hashtags =
        (v.hashtags as string) || String(v.expand?.canal?.tipo_rede === 'linkedin' ? '' : '') || ''

      const entrega = await entregarCriativo({
        cliente: 'Treinari',
        tipo: tipoNome,
        canal: canalNome,
        gancho,
        texto: v.texto || '',
        hashtags,
        criativoId: v.id,
        ordem: 1,
        briefing,
        pecas,
        quando,
      })

      // Registra no sistema: sem isso a tela sabe, o sistema não.
      await pb.send('/backend/v1/gerar/entregue', {
        method: 'POST',
        body: {
          variante: v.id,
          pasta: entrega.caminho,
          folder_id: entrega.folderId,
          arquivos: entrega.arquivos,
          manifest: entrega.manifest,
        },
      })

      toast({
        title: 'Gravado no Drive',
        description: `${entrega.arquivos.length} arquivo(s) em ${entrega.caminho}`,
      })
      await carregar()
    } catch (err: any) {
      const msg =
        err?.response?.message ||
        err?.message ||
        'O Drive recusou a gravação. Nada foi marcado como entregue.'
      toast({ title: 'Não entregou', description: msg })
    } finally {
      setEntregando('')
    }
  }

  const itemPorVariante = useMemo(() => {
    const m: Record<string, Item> = {}
    ;(plano?.itens || []).forEach((i) => (m[i.variante] = i))
    return m
  }, [plano])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Gerar criativos</h2>
          <p className="text-sm text-muted-foreground">
            Escolha as notícias aprovadas que viram criativo. O sistema monta a peça e grava no
            Drive. Nada é publicado aqui.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={drive === 'connected' ? 'default' : 'outline'} className="gap-1">
            <HardDriveDownload className="h-3 w-3" />
            Drive: {drive === 'connected' ? 'conectado' : 'não conectado'}
          </Badge>
          <Button variant="outline" size="sm" onClick={carregar} disabled={carregando}>
            <RefreshCw className={`h-4 w-4 ${carregando ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {drive !== 'connected' && (
        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>O Drive não está conectado</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>
              Sem o Drive, a peça pode ser montada mas não tem onde ser gravada. Conecte a conta
              para o criativo terminar no histórico.
            </p>
            <Button size="sm" onClick={() => conectarDrive()}>
              Conectar Google Drive
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* ------------------------------------------------ filtros */}
      <Card>
        <CardContent className="p-4">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="space-y-1">
              <Label className="text-xs">Canal</Label>
              <Select value={fCanal} onValueChange={setFCanal}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  {canais.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Tipo</Label>
              <Select value={fTipo} onValueChange={setFTipo}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  {tipos.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1 md:col-span-2">
              <Label className="text-xs">Buscar no gancho ou na notícia</Label>
              <Input
                value={fBusca}
                onChange={(e) => setFBusca(e.target.value)}
                placeholder="custo, produtividade…"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ------------------------------------------------ lista */}
      {carregando && <p className="text-sm text-muted-foreground">Carregando…</p>}

      {!carregando && erroCarga && (
        <Alert variant="destructive">
          <XCircle className="h-4 w-4" />
          <AlertTitle>Não carregou</AlertTitle>
          <AlertDescription>{erroCarga}</AlertDescription>
        </Alert>
      )}

      {!carregando && !erroCarga && visiveis.length === 0 && (
        <Card>
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            {linhas.length === 0
              ? 'Nenhuma variante aprovada ainda. Aprove um rascunho em Aprovar para ele aparecer aqui.'
              : 'Nenhuma variante com esses filtros.'}
          </CardContent>
        </Card>
      )}

      {visiveis.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base">
                {visiveis.length} aprovada(s) · {selecionadas.length} selecionada(s)
              </CardTitle>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => marcarTodasVisiveis(true)}>
                  Marcar todas
                </Button>
                <Button variant="ghost" size="sm" onClick={() => marcarTodasVisiveis(false)}>
                  Limpar
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y">
              {visiveis.map((l) => {
                const marcada = !!marcadas[l.id]
                const item = itemPorVariante[l.id]
                return (
                  <div
                    key={l.id}
                    className={`flex items-start gap-3 p-4 ${marcada ? 'bg-secondary/60' : ''}`}
                  >
                    <Checkbox
                      checked={marcada}
                      onCheckedChange={(v) => marcar(l.id, !!v)}
                      className="mt-1"
                      aria-label={`Selecionar ${l.gancho || l.id}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="text-[11px]">
                          {l.tipo_nome || FORMATO_LABEL[l.formato] || l.formato}
                        </Badge>
                        <Badge variant="secondary" className="text-[11px]">
                          {l.canal_nome || 'sem canal'}
                        </Badge>
                        {l.tem_briefing ? (
                          <Badge variant="outline" className="text-[11px] gap-1">
                            <CheckCircle2 className="h-3 w-3" /> instruções
                          </Badge>
                        ) : (
                          <Badge variant="destructive" className="text-[11px] gap-1">
                            <AlertTriangle className="h-3 w-3" /> sem instruções
                          </Badge>
                        )}
                        {l.drive_pasta && (
                          <Badge variant="default" className="text-[11px] gap-1">
                            <FolderOpen className="h-3 w-3" /> no Drive
                          </Badge>
                        )}
                      </div>
                      <div className="mt-1 truncate text-sm font-medium">
                        {l.gancho || '(sem gancho)'}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {l.veiculo ? `${l.veiculo} · ` : ''}
                        {l.noticia_titulo}
                      </div>

                      {item && (
                        <div className="mt-2 space-y-1">
                          {item.estado === 'pronto_para_gerar' ? (
                            <div className="text-xs text-emerald-700">
                              {item.pedidos?.length || 0} peça(s) de mídia ·{' '}
                              {Array.from(new Set((item.pedidos || []).map((p) => p.provedor)))
                                .filter(Boolean)
                                .join(', ') || 'sem provedor'}
                            </div>
                          ) : (
                            <div className="text-xs text-destructive">
                              {ESTADO_ROTULO[item.estado || ''] || item.estado}: {item.erro}
                            </div>
                          )}
                          {(item.avisos || []).map((a, i) => (
                            <div key={i} className="text-xs text-amber-700">
                              {a}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => entregar(l.id)}
                        disabled={entregando === l.id || !l.tem_briefing}
                        title={
                          l.tem_briefing
                            ? 'Montar e gravar no Drive'
                            : 'Gere as instruções de IA antes'
                        }
                      >
                        {entregando === l.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Upload className="h-4 w-4" />
                        )}
                        Entregar
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => marcarNoticiaInteira(l)}
                        title="Marcar todas as variantes desta notícia"
                      >
                        Notícia inteira
                      </Button>
                      {l.drive_pasta && (
                        <a
                          href={
                            l.drive_pasta.startsWith('http')
                              ? l.drive_pasta
                              : linkPasta(l.drive_pasta)
                          }
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs underline underline-offset-4"
                        >
                          Abrir pasta
                        </a>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* ------------------------------------------------ barra de ação */}
      {selecionadas.length > 0 && (
        <div className="sticky bottom-4 z-10">
          <Card className="border-primary/40 shadow-lg">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="text-sm">
                <strong>{selecionadas.length}</strong> selecionada(s)
                {plano && (
                  <span className="text-muted-foreground">
                    {' '}
                    · {plano.prontos} pronta(s) · {plano.bloqueados} bloqueada(s)
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={verPlano} disabled={calculando}>
                  {calculando ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Ver plano de mídia'}
                </Button>
                <Button onClick={gerar} disabled={!plano || gerando || plano.prontos === 0}>
                  {gerando ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                  Gerar selecionados
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ------------------------------------------------ diálogo do plano */}
      <Dialog open={!!plano} onOpenChange={(o) => !o && setPlano(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Plano de mídia</DialogTitle>
            <DialogDescription>
              O que será gerado e por qual provedor, antes de qualquer chamada. Peça tipográfica não
              aparece aqui — ela não precisa de mídia.
            </DialogDescription>
          </DialogHeader>

          {plano && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-md border p-3">
                  <div className="text-xs text-muted-foreground">Selecionadas</div>
                  <div className="text-xl font-semibold">{plano.total}</div>
                </div>
                <div className="rounded-md border p-3">
                  <div className="text-xs text-muted-foreground">Prontas</div>
                  <div className="text-xl font-semibold text-emerald-700">{plano.prontos}</div>
                </div>
                <div className="rounded-md border p-3">
                  <div className="text-xs text-muted-foreground">Bloqueadas</div>
                  <div className="text-xl font-semibold text-destructive">{plano.bloqueados}</div>
                </div>
              </div>

              {plano.resumo.length > 0 && (
                <div>
                  <div className="mb-2 text-sm font-medium">Total por ação</div>
                  <div className="space-y-1">
                    {plano.resumo.map((r) => (
                      <div
                        key={r.acao_chave}
                        className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                      >
                        <span>{r.acao}</span>
                        <span className="text-muted-foreground">
                          {r.pecas} peça(s) · {r.provedor}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <Separator />

              <div className="space-y-2">
                <div className="text-sm font-medium">Item por item</div>
                {(plano.itens || []).map((i) => (
                  <div key={i.variante} className="rounded-md border p-3 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate font-medium">{i.gancho || i.variante}</div>
                        <div className="text-xs text-muted-foreground">
                          {i.tipo} · {FORMATO_LABEL[i.formato || ''] || i.formato}
                        </div>
                      </div>
                      <Badge variant={i.estado === 'pronto_para_gerar' ? 'default' : 'destructive'}>
                        {ESTADO_ROTULO[i.estado || ''] || i.estado}
                      </Badge>
                    </div>

                    {(i.pedidos || []).length > 0 && (
                      <div className="mt-2 space-y-1">
                        {(i.pedidos || []).map((p, idx) => (
                          <div key={idx} className="flex items-center justify-between text-xs">
                            <span>
                              {p.papel} → {p.acao_nome}
                            </span>
                            <span className="text-muted-foreground">
                              {p.provedor}
                              {p.modelo ? ` · ${p.modelo}` : ''}
                              {!p.tem_chave ? ' · sem chave' : ''}
                              {p.testado !== 'ok' ? ' · não testado' : ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {(i.faltando || []).map((f, idx) => (
                      <div key={idx} className="mt-2 rounded bg-destructive/10 p-2 text-xs">
                        <strong>{f.papel}</strong> ({f.acao}): {f.motivo}
                        {f.candidatos && f.candidatos.length > 0 && (
                          <div className="mt-1 text-muted-foreground">
                            Capazes: {f.candidatos.join(', ')}
                          </div>
                        )}
                      </div>
                    ))}

                    {i.erro && !(i.faltando || []).length && (
                      <div className="mt-2 rounded bg-destructive/10 p-2 text-xs">{i.erro}</div>
                    )}
                  </div>
                ))}
              </div>

              {plano.bloqueados > 0 && (
                <Alert>
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>Há itens bloqueados</AlertTitle>
                  <AlertDescription>
                    Eles não serão gerados. Resolva o que está em vermelho em Motores de mídia, ou
                    gere as instruções no card de aprovação.
                  </AlertDescription>
                </Alert>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setPlano(null)}>
              Fechar
            </Button>
            <Button onClick={gerar} disabled={gerando || !plano || plano.prontos === 0}>
              {gerando ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              Gerar {plano?.prontos || 0} pronta(s)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------ resultado do lote */}
      {resultado && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Resultado do lote</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {(resultado.itens || []).map((i: any, idx: number) => (
              <div key={idx} className="flex items-start justify-between gap-2 rounded border p-2">
                <div className="min-w-0">
                  <div className="truncate font-medium">{i.gancho || i.variante}</div>
                  <div className="text-xs text-muted-foreground">{i.mensagem || i.estado}</div>
                </div>
                <Badge variant={i.ok ? 'default' : 'destructive'}>{i.estado}</Badge>
              </div>
            ))}
            <p className="text-xs text-muted-foreground">
              Nada foi publicado. Use <strong>Entregar</strong> em cada item para montar e gravar no
              Drive.
            </p>
          </CardContent>
        </Card>
      )}

      <p className="text-xs text-muted-foreground">
        Ajuste o cadastro em{' '}
        <Link to="/painel/motores" className="underline underline-offset-4">
          Motores de mídia
        </Link>{' '}
        e as ações de cada tipo em{' '}
        <Link to="/painel/config" className="underline underline-offset-4">
          Configuração
        </Link>
        .
      </p>
    </div>
  )
}
