import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import pb, {
  ANGULO_LABEL,
  FORMATO_LABEL,
  PUBLICO_LABEL,
  contarCaracteres,
  type Variante,
} from '@/lib/pocketbase/client'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { Separator } from '@/components/ui/separator'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { useToast } from '@/hooks/use-toast'
import { ehArtigo } from '@/lib/criativos'
import { ArrowUpRight, Check, ExternalLink, Pencil, X } from 'lucide-react'

// Motivos usados se a coleção não puder ser lida ou estiver vazia.
const MOTIVOS_PADRAO = [
  'Não é o nosso tom',
  'Fato errado ou desatualizado',
  'Já falamos disso recentemente',
  'Não interessa ao nosso público',
  'Sem relação com o que vendemos',
]

const COR_ANGULO: Record<string, string> = {
  prova: 'bg-blue-100 text-blue-800',
  objecao: 'bg-amber-100 text-amber-900',
  autoridade: 'bg-violet-100 text-violet-800',
  opiniao: 'bg-muted text-muted-foreground',
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{rotulo}</div>
      <div className="text-xs text-foreground/80 truncate" title={valor}>
        {valor || '—'}
      </div>
    </div>
  )
}

import BriefingCriativo from '@/components/aprovacao/BriefingCriativo'

export default function Aprovacao() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const [variantes, setVariantes] = useState<Variante[]>([])
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState<string>('')
  const [editando, setEditando] = useState<Record<string, string>>({})
  const [editandoGanchoId, setEditandoGanchoId] = useState<string>('')
  const [valorGancho, setValorGancho] = useState('')
  const [motivos, setMotivos] = useState<string[]>(MOTIVOS_PADRAO)

  const [canal, setCanal] = useState('todos')
  const [angulo, setAngulo] = useState('todos')
  const [tipo, setTipo] = useState('todos')
  const [tipos, setTipos] = useState<{ id: string; nome: string }[]>([])

  useEffect(() => {
    if (!pb.authStore.isValid) {
      navigate('/', { replace: true })
      return
    }
    carregar()
    carregarMotivos()
    carregarTipos()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Tipos de criativo cadastrados, na mesma convenção das outras telas
  // (Aprovados/Motores): getFullList ordenado por nome.
  async function carregarTipos() {
    try {
      const lista = await pb
        .collection('tipos_criativo')
        .getFullList<{ id: string; nome: string }>({
          sort: 'nome',
          requestKey: null,
        })
      setTipos(lista)
    } catch {
      setTipos([])
    }
  }

  // Motivos de descarte cadastrados na configuração, na mesma ordem da aba.
  async function carregarMotivos() {
    try {
      const lista = await pb
        .collection('motivos_descarte')
        .getFullList<{ nome: string }>({ requestKey: null })
      const nomes = lista
        .map((m) => String(m.nome || '').trim())
        .filter((n) => n !== '')
        .sort((a, b) => a.localeCompare(b))
      setMotivos(nomes.length > 0 ? nomes : MOTIVOS_PADRAO)
    } catch {
      setMotivos(MOTIVOS_PADRAO)
    }
  }

  async function carregar() {
    setCarregando(true)
    try {
      const lista = await pb.collection('variantes').getFullList<Variante>({
        filter: 'status = "rascunho"',
        expand: 'noticia,canal,tipo_criativo',
      })
      setVariantes(lista)
    } catch {
      toast({ title: 'Não consegui carregar', description: 'Verifique se você está conectado.' })
    } finally {
      setCarregando(false)
    }
  }

  const canaisDisponiveis = useMemo(() => {
    const m = new Map<string, string>()
    variantes.forEach((v) => {
      const nome = v.expand?.canal?.nome || 'Canal'
      m.set(v.canal, nome)
    })
    return Array.from(m.entries())
  }, [variantes])

  const filtradas = variantes.filter(
    (v) =>
      (canal === 'todos' || v.canal === canal) &&
      (angulo === 'todos' || v.angulo === angulo) &&
      (tipo === 'todos' || v.tipo_criativo === tipo),
  )

  function textoAtual(v: Variante) {
    return editando[v.id] !== undefined ? editando[v.id] : v.texto
  }

  function foiEditado(v: Variante) {
    return textoAtual(v) !== (v.texto_gerado_original || v.texto)
  }

  // Aprovação em um clique: o briefing (instruções para o criativo) é
  // preenchido automaticamente pelo servidor com a skill do tipo de criativo
  // (hook aprovar_variante). Sem skill, o backend bloqueia e o item fica na fila.
  async function aprovar(v: Variante) {
    setSalvando(v.id)
    try {
      const texto = textoAtual(v)
      await pb.collection('variantes').update(v.id, {
        texto,
        status: 'aprovado',
        aprovado_em: new Date().toISOString(),
      })
      // Status "aprovado" já foi confirmado pelo servidor: o card sai da fila agora.
      setVariantes((atual) => atual.filter((x) => x.id !== v.id))
      toast({
        title: 'Aprovado',
        description: 'Guardado para publicar no próximo dia do calendário.',
      })
      if (v.noticia) {
        // Marcar a notícia não pode impedir a saída do card da fila.
        try {
          await pb.collection('noticias').update(v.noticia, { virou_conteudo: true })
        } catch {
          // Falha isolada: a variante já está aprovada e a fila já foi atualizada.
        }
      }
    } catch (err: any) {
      // O backend bloqueia a aprovação quando o tipo de criativo não tem
      // skill cadastrada: sem skill não há instruções para o criativo, e a
      // variante volta para a fila (o status não muda).
      const mensagem = String(err?.response?.message || err?.message || '')
      const semSkill = mensagem.includes('skill')
      toast({
        title: 'Não consegui aprovar',
        description: semSkill
          ? mensagem
          : 'Tente de novo. Se persistir, veja se o tipo de criativo tem Skill cadastrada.',
      })
    } finally {
      setSalvando('')
    }
  }

  async function salvarGancho(v: Variante) {
    setSalvando(v.id)
    try {
      const gancho = valorGancho
      await pb.collection('variantes').update(v.id, { gancho })
      setVariantes((atual) => atual.map((x) => (x.id === v.id ? { ...x, gancho } : x)))
      setEditandoGanchoId('')
      toast({ title: 'Gancho atualizado' })
    } catch {
      toast({ title: 'Não consegui salvar o gancho', description: 'Tente de novo.' })
    } finally {
      setSalvando('')
    }
  }

  async function descartar(v: Variante, motivo: string) {
    setSalvando(v.id)
    try {
      await pb
        .collection('variantes')
        .update(v.id, { status: 'descartado', motivo_descarte: motivo })
      setVariantes((atual) => atual.filter((x) => x.id !== v.id))
      toast({ title: 'Descartado', description: motivo })
    } catch {
      toast({ title: 'Não consegui descartar', description: 'Tente de novo.' })
    } finally {
      setSalvando('')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Aprovar</h2>
          <p className="text-sm text-muted-foreground">
            {carregando
              ? 'Carregando…'
              : filtradas.length === 0
                ? 'Nada esperando você.'
                : `${filtradas.length} ${filtradas.length === 1 ? 'rascunho' : 'rascunhos'} esperando você`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select value={tipo} onValueChange={(v) => setTipo(v || 'todos')}>
            <SelectTrigger className="w-[190px] h-9">
              <SelectValue placeholder="Tipo de post" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os tipos</SelectItem>
              {tipos.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={canal} onValueChange={(v) => setCanal(v || 'todos')}>
            <SelectTrigger className="w-[190px] h-9">
              <SelectValue placeholder="Canal" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os canais</SelectItem>
              {canaisDisponiveis.map(([id, nome]) => (
                <SelectItem key={id} value={id}>
                  {nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={angulo} onValueChange={(v) => setAngulo(v || 'todos')}>
            <SelectTrigger className="w-[170px] h-9">
              <SelectValue placeholder="Ângulo" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os ângulos</SelectItem>
              {Object.entries(ANGULO_LABEL).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {!carregando && filtradas.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center space-y-2">
            <p className="text-sm text-foreground font-medium">Caixa vazia.</p>
            <p className="text-sm text-muted-foreground">
              Quando o motor de geração estiver ligado, os rascunhos do dia aparecem aqui. Nada é
              publicado sem você aprovar.
            </p>
            <Button variant="outline" size="sm" onClick={() => navigate('/painel/noticias')}>
              Ver as notícias coletadas
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {filtradas.map((v) => (
          <Card key={v.id} className="overflow-hidden">
            <CardContent className="p-4 space-y-3">
              <div className="flex items-center gap-1.5 flex-wrap">
                <Badge variant="outline" className="font-normal">
                  {v.expand?.canal?.nome || 'Canal'}
                </Badge>
                <Badge variant="outline" className="font-normal">
                  {FORMATO_LABEL[v.formato] || v.formato}
                </Badge>
                <span
                  className={`text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded ${COR_ANGULO[v.angulo] || 'bg-muted text-foreground'}`}
                >
                  {ANGULO_LABEL[v.angulo] || v.angulo}
                </span>
                <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                  voz {v.voz === 'eu' ? '"eu"' : '"nós"'}
                </span>
                {foiEditado(v) && (
                  <Badge
                    variant="outline"
                    className="font-normal border-brand/50 bg-brand/10 text-brand-foreground"
                  >
                    editado
                  </Badge>
                )}
              </div>

              <div className="space-y-1">
                <p className="text-sm font-medium leading-snug text-foreground">
                  {v.expand?.noticia?.titulo || 'Notícia'}
                </p>
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  <span>{v.expand?.noticia?.fonte || '—'}</span>
                  <span>·</span>
                  <span>
                    {v.expand?.noticia?.data_publicacao
                      ? new Date(v.expand.noticia.data_publicacao).toLocaleDateString('pt-BR')
                      : '—'}
                  </span>
                  {v.expand?.noticia?.url && (
                    <a
                      href={v.expand.noticia.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 underline text-brand-foreground hover:text-brand"
                    >
                      original <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>

              <Separator />

              <div className="grid grid-cols-2 gap-3">
                <Linha rotulo="Público" valor={PUBLICO_LABEL[v.publico] || v.publico} />
                <Linha rotulo="Objeção que trata" valor={v.objecao} />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    Gancho
                  </div>
                  {editandoGanchoId !== v.id && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 px-1.5 text-[10px] text-muted-foreground hover:text-brand-foreground"
                      aria-label="Editar gancho"
                      onClick={() => {
                        setEditandoGanchoId(v.id)
                        setValorGancho(v.gancho)
                      }}
                    >
                      <Pencil className="h-3 w-3 mr-0.5" />
                      Editar
                    </Button>
                  )}
                </div>
                {editandoGanchoId === v.id ? (
                  <div className="space-y-2">
                    <Textarea
                      value={valorGancho}
                      onChange={(e) => setValorGancho(e.target.value)}
                      aria-label="Texto do gancho"
                      className="min-h-[80px] text-sm leading-snug bg-secondary"
                      disabled={salvando === v.id}
                    />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() => salvarGancho(v)}
                        disabled={salvando === v.id}
                      >
                        <Check className="h-3.5 w-3.5 mr-1" />
                        Salvar gancho
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setEditandoGanchoId('')}
                        disabled={salvando === v.id}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm leading-snug text-foreground bg-secondary border rounded-md p-2">
                    {v.gancho}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    Texto
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {contarCaracteres(textoAtual(v))} caracteres
                  </div>
                </div>
                <Textarea
                  value={textoAtual(v)}
                  onChange={(e) => setEditando((a) => ({ ...a, [v.id]: e.target.value }))}
                  className="min-h-[190px] text-sm leading-relaxed"
                />
                {v.hashtags && (
                  <p className="text-[11px] text-muted-foreground break-words">{v.hashtags}</p>
                )}
              </div>

              {ehArtigo(v) ? (
                <p className="text-[11px] text-muted-foreground leading-snug border border-dashed rounded-md bg-secondary/40 px-2.5 py-2">
                  Artigo é texto: o produto é o campo acima, pronto para colar no LinkedIn. Não gera
                  instruções de criativo.
                </p>
              ) : (
                <BriefingCriativo variante={v} />
              )}

              <div className="flex gap-2 pt-1">
                <Button
                  className="flex-1"
                  size="sm"
                  onClick={() => aprovar(v)}
                  disabled={salvando === v.id}
                >
                  <Check className="h-4 w-4 mr-1" />
                  Aprovar
                </Button>

                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="outline" size="sm" disabled={salvando === v.id}>
                      <X className="h-4 w-4 mr-1" />
                      Descartar
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Descartar este rascunho?</AlertDialogTitle>
                      <AlertDialogDescription>
                        O texto não será publicado. Diga o motivo, porque é ele que ensina o sistema
                        a não repetir o erro.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <div className="space-y-2">
                      {motivos.map((m, i) => (
                        <Button
                          key={`${i}-${m}`}
                          variant="outline"
                          size="sm"
                          className="w-full justify-start font-normal"
                          onClick={() => descartar(v, m)}
                        >
                          {m}
                        </Button>
                      ))}
                    </div>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>

              <p className="text-[10px] text-muted-foreground">
                Aprovar não publica. Guarda para o próximo dia ativo do calendário (2ª, 4ª e 6ª, às
                18h).
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {filtradas.length > 0 && (
        <p className="text-xs text-muted-foreground flex items-center gap-1">
          <ArrowUpRight className="h-3 w-3" />
          Se você editar o texto antes de aprovar, o sistema usa a edição para aprender o seu
          padrão.
        </p>
      )}
    </div>
  )
}
