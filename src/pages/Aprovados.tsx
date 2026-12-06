import { useEffect, useMemo, useState } from 'react'
import pb, { ANGULO_LABEL, FORMATO_LABEL, type Variante } from '@/lib/pocketbase/client'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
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
import { CalendarClock, CheckCircle2, ExternalLink, Info } from 'lucide-react'
import CardPublicado from '@/components/aprovados/CardPublicado'

export type FiltroAprovados = 'esperando' | 'publicados'

type Calendario = {
  id: string
  dia_semana: string
  formato: string
  pilar: string
  horario: string
  ativo: boolean
}

const NOME_DIA = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado']
const DIA_ROTULO: Record<string, string> = {
  domingo: 'Domingo',
  segunda: 'Segunda',
  terca: 'Terça',
  quarta: 'Quarta',
  quinta: 'Quinta',
  sexta: 'Sexta',
  sabado: 'Sábado',
}

// Proximo dia ativo do calendario a partir de hoje, respeitando o formato.
function proximaJanela(cal: Calendario[], formato: string): { dia: string; data: Date } | null {
  const ativos = cal.filter((c) => c.ativo)
  if (ativos.length === 0) return null

  const doFormato = ativos.filter((c) => c.formato === formato)
  const candidatos = doFormato.length > 0 ? doFormato : ativos

  const hoje = new Date()
  for (let d = 1; d <= 8; d++) {
    const tentativa = new Date(hoje)
    tentativa.setDate(hoje.getDate() + d)
    const nomeDia = NOME_DIA[tentativa.getDay()]
    const achou = candidatos.find((c) => c.dia_semana === nomeDia)
    if (achou) {
      const [h, m] = (achou.horario || '18:00').split(':')
      tentativa.setHours(Number(h) || 18, Number(m) || 0, 0, 0)
      return { dia: achou.dia_semana, data: tentativa }
    }
  }
  return null
}

export default function Aprovados() {
  const { toast } = useToast()
  const [variantes, setVariantes] = useState<Variante[]>([])
  const [publicadas, setPublicadas] = useState<any[]>([])
  const [cal, setCal] = useState<Calendario[]>([])
  const [carregando, setCarregando] = useState(true)
  const [ocupado, setOcupado] = useState('')
  const [filtro, setFiltro] = useState<FiltroAprovados>('esperando')
  const [tipos, setTipos] = useState<{ id: string; nome: string }[]>([])
  const [filtroTipo, setFiltroTipo] = useState('')

  async function carregar() {
    setCarregando(true)
    try {
      const [v, c, p, t] = await Promise.all([
        pb.collection('variantes').getFullList<Variante>({
          filter: 'status = "aprovado"',
          expand: 'noticia,canal,tipo_criativo',
          sort: '-aprovado_em',
        }),
        pb.collection('calendario_publicacao').getFullList<Calendario>({ sort: 'horario' }),
        pb.collection('publicacoes').getFullList({
          expand: 'variante,variante.noticia,variante.tipo_criativo,canal',
          sort: '-publicado_em',
        }),
        pb.collection('tipos_criativo').getFullList<{ id: string; nome: string }>({
          sort: 'nome',
          requestKey: null,
        }),
      ])
      setVariantes(v)
      setCal(c)
      setPublicadas(p)
      setTipos(t)
    } catch {
      toast({ title: 'Não consegui carregar a fila' })
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Marcar como publicado nao publica nada: registra que saiu, para o historico
  // e a metrica terem onde se pendurar. Publicacao por API ainda nao existe.
  async function registrarPublicacao(v: Variante) {
    setOcupado(v.id)
    try {
      await pb.collection('publicacoes').create({
        variante: v.id,
        canal: v.canal,
        publicado_em: new Date().toISOString(),
        status: 'ok',
      })
      await pb.collection('variantes').update(v.id, {
        status: 'publicado',
      })
      toast({
        title: 'Registrado como publicado',
        description: 'Saiu da fila. O histórico guarda que foi você quem publicou.',
      })
      await carregar()
    } catch {
      toast({ title: 'Não consegui registrar', description: 'Tente de novo.' })
    } finally {
      setOcupado('')
    }
  }

  async function devolver(v: Variante) {
    setOcupado(v.id)
    try {
      await pb.collection('variantes').update(v.id, { status: 'rascunho', aprovado_em: '' })
      toast({ title: 'Devolvido para aprovação' })
      await carregar()
    } catch {
      toast({ title: 'Não consegui devolver' })
    } finally {
      setOcupado('')
    }
  }

  const proximoEmGeral = useMemo(() => proximaJanela(cal, 'carrossel'), [cal])

  // Filtro por tipo de criativo: '' = todos. O campo tipo_criativo da variante
  // guarda o id da relacao, presente tanto na fila quanto no expand da publicacao.
  const variantesFiltradas = useMemo(
    () => (filtroTipo ? variantes.filter((v) => v.tipo_criativo === filtroTipo) : variantes),
    [variantes, filtroTipo],
  )

  const publicadasFiltradas = useMemo(
    () =>
      filtroTipo
        ? publicadas.filter(
            (p) => (p.expand?.variante as Variante | undefined)?.tipo_criativo === filtroTipo,
          )
        : publicadas,
    [publicadas, filtroTipo],
  )

  const contarPorTipo = (tipoId: string) =>
    variantes.filter((v) => v.tipo_criativo === tipoId).length +
    publicadas.filter((p) => (p.expand?.variante as Variante | undefined)?.tipo_criativo === tipoId)
      .length

  const renderPublicadas = () => {
    if (carregando) return <p className="text-sm text-muted-foreground">Carregando…</p>
    if (publicadasFiltradas.length === 0)
      return (
        <Card>
          <CardContent className="py-10 text-center space-y-2">
            <p className="text-sm text-foreground font-medium">
              {filtroTipo ? 'Nada publicado desse tipo.' : 'Nada publicado ainda.'}
            </p>
            <p className="text-sm text-muted-foreground">
              Quando você clicar em "Já publiquei" na fila, o post aparece aqui com o texto
              completo.
            </p>
          </CardContent>
        </Card>
      )
    return (
      <div className="space-y-3">
        {publicadasFiltradas.map((p) => {
          const v = p.expand?.variante as Variante | undefined
          if (!v) return null
          return <CardPublicado key={p.id} publicacao={p} variante={v} />
        })}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Aprovados</h2>
        <p className="text-sm text-muted-foreground">
          O que você aprovou e ainda não saiu. Aprovado fora do dia do calendário espera o próximo —
          é isso que impede publicação em rajada.
        </p>
      </div>

      {proximoEmGeral && (
        <Alert>
          <CalendarClock className="h-4 w-4" />
          <AlertTitle>
            Próxima janela: {DIA_ROTULO[proximoEmGeral.dia]},{' '}
            {proximoEmGeral.data.toLocaleDateString('pt-BR')}
          </AlertTitle>
          <AlertDescription>
            Aprovado antes disso espera esse horário. Se você publicar por fora, registre aqui para
            o histórico ficar certo.
          </AlertDescription>
        </Alert>
      )}

      {!proximoEmGeral && !carregando && (
        <Alert>
          <Info className="h-4 w-4" />
          <AlertTitle>Sem dia ativo no calendário</AlertTitle>
          <AlertDescription>
            Nenhum dia está ligado, então não há janela de publicação. Ligue na Configuração.
          </AlertDescription>
        </Alert>
      )}

      <div
        className="inline-flex rounded-lg border bg-muted p-1"
        role="tablist"
        aria-label="Filtrar por situação"
      >
        <button
          type="button"
          role="tab"
          aria-selected={filtro === 'esperando'}
          onClick={() => setFiltro('esperando')}
          className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
            filtro === 'esperando'
              ? 'bg-background shadow-sm text-foreground'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          Esperando ({variantesFiltradas.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={filtro === 'publicados'}
          onClick={() => setFiltro('publicados')}
          className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
            filtro === 'publicados'
              ? 'bg-background shadow-sm text-foreground'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          Publicados ({publicadasFiltradas.length})
        </button>
      </div>

      {tipos.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filtrar por tipo de criativo"
        >
          <button
            type="button"
            aria-pressed={filtroTipo === ''}
            onClick={() => setFiltroTipo('')}
            className={`px-2.5 py-1 rounded-full border text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
              filtroTipo === ''
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-background text-muted-foreground hover:text-foreground hover:border-foreground/40'
            }`}
          >
            Todos os tipos
          </button>
          {tipos.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={filtroTipo === t.id}
              onClick={() => setFiltroTipo(filtroTipo === t.id ? '' : t.id)}
              className={`px-2.5 py-1 rounded-full border text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                filtroTipo === t.id
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background text-muted-foreground hover:text-foreground hover:border-foreground/40'
              }`}
            >
              {t.nome} <span className="opacity-70 tabular-nums">{contarPorTipo(t.id)}</span>
            </button>
          ))}
        </div>
      )}

      {filtro === 'publicados' && renderPublicadas()}

      {filtro === 'esperando' && (
        <>
          {carregando && <p className="text-sm text-muted-foreground">Carregando…</p>}

          {!carregando && variantesFiltradas.length === 0 && (
            <Card>
              <CardContent className="py-10 text-center space-y-2">
                <p className="text-sm text-foreground font-medium">
                  {filtroTipo ? 'Nada aprovado desse tipo.' : 'Nada aprovado esperando.'}
                </p>
                <p className="text-sm text-muted-foreground">
                  Quando você aprovar um rascunho, ele aparece aqui até ser publicado.
                </p>
              </CardContent>
            </Card>
          )}

          <div className="space-y-3">
            {variantesFiltradas.map((v) => {
              const janela = proximaJanela(cal, v.formato)
              return (
                <Card key={v.id}>
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Badge variant="outline" className="font-normal">
                        {v.expand?.canal?.nome || 'Canal'}
                      </Badge>
                      <Badge variant="outline" className="font-normal">
                        {FORMATO_LABEL[v.formato] || v.formato}
                      </Badge>
                      <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200">
                        {ANGULO_LABEL[v.angulo] || v.angulo}
                      </span>
                      <Badge className="font-normal bg-emerald-700 hover:bg-emerald-700 text-emerald-50 text-[10px]">
                        aprovado
                      </Badge>
                    </div>

                    <p className="text-sm font-medium text-foreground leading-snug">
                      {v.expand?.noticia?.titulo || 'Notícia'}
                    </p>

                    {janela && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <CalendarClock className="h-3.5 w-3.5" />
                        Próxima janela para {FORMATO_LABEL[v.formato] || v.formato}:{' '}
                        {DIA_ROTULO[janela.dia]}, {janela.data.toLocaleDateString('pt-BR')} às{' '}
                        {janela.data.toLocaleTimeString('pt-BR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    )}

                    <Separator />

                    <div className="space-y-1">
                      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                        Gancho
                      </div>
                      <p className="text-sm text-foreground bg-secondary border rounded-md p-2">
                        {v.gancho}
                      </p>
                    </div>

                    <details className="text-sm">
                      <summary className="cursor-pointer text-xs text-muted-foreground select-none">
                        Ver o texto completo
                      </summary>
                      <p className="mt-2 whitespace-pre-line text-foreground/90 leading-relaxed">
                        {v.texto}
                      </p>
                    </details>

                    {v.instrucoes_criativo && !ehArtigo(v) && (
                      <details className="text-sm">
                        <summary className="cursor-pointer text-xs text-muted-foreground select-none">
                          Instruções para o criativo
                        </summary>
                        <p className="mt-2 whitespace-pre-line text-brand-foreground leading-relaxed bg-brand/10 border border-brand/30 rounded-md p-2">
                          {v.instrucoes_criativo}
                        </p>
                      </details>
                    )}

                    {v.expand?.noticia?.url && (
                      <a
                        href={v.expand.noticia.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] underline text-muted-foreground hover:text-brand-foreground inline-flex items-center gap-1"
                      >
                        matéria de origem <ExternalLink className="h-3 w-3" />
                      </a>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button size="sm" disabled={ocupado === v.id}>
                            <CheckCircle2 className="h-4 w-4 mr-1" />
                            Já publiquei
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Registrar que este post saiu?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Isto <strong>não publica</strong> nada — publicação por API ainda não
                              está ligada. Serve para tirar da fila e marcar a data no histórico,
                              que é onde a métrica vai se pendurar depois.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction onClick={() => registrarPublicacao(v)}>
                              Registrar
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => devolver(v)}
                        disabled={ocupado === v.id}
                      >
                        Devolver para aprovação
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
