import { useEffect, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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
import { AlertTriangle, CheckCircle2, Play, XCircle } from 'lucide-react'

type Resumo = {
  fontes: number
  termos: number
  canais: number
  ultimo: any | null
}

type Resultado = {
  ok: boolean
  motivo?: string
  mensagem?: string
  noticias?: number
  variantes?: number
  chamadas_ia?: number
  erros?: string[]
  fontes_com_erro?: string[]
}

const TETO_IA = 8

export default function Disparar() {
  const { toast } = useToast()
  const [resumo, setResumo] = useState<Resumo>({ fontes: 0, termos: 0, canais: 0, ultimo: null })
  const [clienteId, setClienteId] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [rodando, setRodando] = useState(false)
  const [resultado, setResultado] = useState<Resultado | null>(null)

  useEffect(() => {
    ;(async () => {
      try {
        const cl = await pb.collection('clientes').getFullList({ filter: 'tipo = "proprio"' })
        if (cl.length === 0) return
        const id = cl[0].id
        setClienteId(id)

        const [f, t, c, d] = await Promise.all([
          pb.collection('fontes').getFullList({ filter: `cliente = "${id}" && ativo = true` }),
          pb.collection('termos').getFullList({ filter: `cliente = "${id}" && ativo = true` }),
          pb.collection('canais').getFullList({ filter: `cliente = "${id}" && ativo = true` }),
          pb.collection('disparos').getFullList({
            filter: `cliente = "${id}"`,
            sort: '-executado_em',
          }),
        ])

        setResumo({
          fontes: f.length,
          termos: t.length,
          canais: c.length,
          ultimo: d.length > 0 ? d[0] : null,
        })
      } catch {
        toast({ title: 'Não consegui carregar o resumo' })
      } finally {
        setCarregando(false)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const pronto = resumo.fontes > 0 && resumo.termos > 0 && resumo.canais > 0

  async function disparar() {
    if (!clienteId) return
    setRodando(true)
    setResultado(null)
    try {
      const r: any = await pb.send('/backend/v1/disparar', {
        method: 'POST',
        body: { cliente: clienteId },
      })
      setResultado(r)
      if (r.ok) {
        toast({
          title: 'Disparo concluído',
          description: `${r.noticias || 0} notícia(s) nova(s), ${r.variantes || 0} rascunho(s).`,
        })
      } else {
        toast({ title: 'Não rodou', description: r.mensagem || 'Falta configuração.' })
      }
    } catch {
      toast({
        title: 'Falhou',
        description: 'O motor devolveu erro. Nada foi publicado — o rascunho é o limite.',
      })
    } finally {
      setRodando(false)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Disparar</h2>
        <p className="text-sm text-muted-foreground">
          Roda agora, sem esperar segunda, quarta ou sexta. Gera rascunho — nunca publica.
        </p>
      </div>

      {carregando && <p className="text-sm text-muted-foreground">Carregando…</p>}

      {!carregando && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardContent className="p-4">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">
                Fontes ativas
              </div>
              <div className="text-2xl font-semibold">{resumo.fontes}</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">
                Termos ativos
              </div>
              <div className="text-2xl font-semibold">{resumo.termos}</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">
                Canais ativos
              </div>
              <div className="text-2xl font-semibold">{resumo.canais}</div>
            </CardContent>
          </Card>
        </div>
      )}

      {!carregando && !pronto && (
        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Falta configuração para rodar</AlertTitle>
          <AlertDescription>
            Precisa de pelo menos uma fonte, um termo e um canal ativos. Hoje: {resumo.fontes}{' '}
            fonte(s), {resumo.termos} termo(s), {resumo.canais} canal(is). Ligue na Configuração.
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-primary">Antes de apertar</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <span className="text-muted-foreground">O que ele faz:</span> lê as fontes ativas,
              filtra pelos termos, grava notícia nova e escreve uma variante por canal ativo.
            </div>
            <div>
              <span className="text-muted-foreground">O que ele não faz:</span> não publica, não
              apaga nada, não mexe no que já está aprovado.
            </div>
          </div>
          <Separator />
          <div className="space-y-1">
            <p className="font-medium text-foreground">Custo: gasta crédito de IA.</p>
            <p className="text-xs">
              Uma chamada de IA por variante. Com {resumo.canais} canal(is) ativo(s), cada notícia
              nova custa até {resumo.canais} chamada(s). O teto por disparo é{' '}
              <strong>{TETO_IA}</strong> — passou disso, ele para e te diz que parou.
            </p>
          </div>
        </CardContent>
      </Card>

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button disabled={!pronto || rodando} size="lg" className="w-full sm:w-auto">
            <Play className="h-4 w-4 mr-2" />
            {rodando ? 'Rodando… pode levar até um minuto' : 'Disparar agora'}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Rodar a busca e a geração agora?</AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <span className="block">
                Vai ler {resumo.fontes} fonte(s) e escrever até {resumo.canais} variante(s) por
                notícia nova, com teto de {TETO_IA} chamadas de IA.
              </span>
              <span className="block">Gasta crédito. Nada é publicado.</span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={disparar}>Rodar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {resultado && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              {resultado.ok ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Rodou
                </>
              ) : (
                <>
                  <XCircle className="h-4 w-4 text-red-600" />
                  Não rodou
                </>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {!resultado.ok && (
              <p className="text-foreground">{resultado.mensagem || 'Motivo não informado.'}</p>
            )}

            {resultado.ok && (
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <div className="text-xs text-muted-foreground">Notícias novas</div>
                  <div className="text-xl font-semibold">{resultado.noticias ?? 0}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Rascunhos</div>
                  <div className="text-xl font-semibold">{resultado.variantes ?? 0}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Chamadas de IA</div>
                  <div className="text-xl font-semibold">{resultado.chamadas_ia ?? 0}</div>
                </div>
              </div>
            )}

            {resultado.fontes_com_erro && resultado.fontes_com_erro.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-medium text-amber-800 dark:text-amber-300">
                  Fonte que não respondeu:
                </p>
                {resultado.fontes_com_erro.map((f, i) => (
                  <p key={i} className="text-xs text-amber-900 dark:text-amber-200">
                    · {f}
                  </p>
                ))}
              </div>
            )}

            {resultado.erros && resultado.erros.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-medium text-foreground">O que ficou de fora:</p>
                {resultado.erros.map((e, i) => (
                  <p key={i} className="text-xs text-muted-foreground">
                    · {e}
                  </p>
                ))}
              </div>
            )}

            {resultado.ok && (resultado.variantes ?? 0) > 0 && (
              <p className="text-xs text-muted-foreground">
                Os rascunhos estão em <strong>Aprovar</strong>. Nada saiu para nenhuma rede.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {resumo.ultimo && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-primary">Último disparo</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="outline" className="font-normal">
                {new Date(resumo.ultimo.executado_em).toLocaleString('pt-BR')}
              </Badge>
              <Badge variant="outline" className="font-normal capitalize">
                {resumo.ultimo.resultado}
              </Badge>
              <span>
                {resumo.ultimo.noticias_novas} notícia(s) · {resumo.ultimo.variantes_geradas}{' '}
                rascunho(s)
              </span>
            </div>
            {resumo.ultimo.mensagem && (
              <p className="text-muted-foreground">{resumo.ultimo.mensagem}</p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
