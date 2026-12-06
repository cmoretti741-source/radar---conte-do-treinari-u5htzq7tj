import { useEffect, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Link2,
  Play,
  Trash2,
  XCircle,
} from 'lucide-react'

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

// Resposta do endpoint /backend/v1/captura/noticias (captura_no_clique.js).
type Captura = {
  ok?: boolean
  total?: number
  mensagem?: string
  fontes_com_erro?: string[]
}

export default function Disparar() {
  const { toast } = useToast()
  const [resumo, setResumo] = useState<Resumo>({ fontes: 0, termos: 0, canais: 0, ultimo: null })
  const [clienteId, setClienteId] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [rodando, setRodando] = useState(false)
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const [gerandoTeste, setGerandoTeste] = useState(false)
  const [limparTeste, setLimparTeste] = useState(false)
  const [resultadoTeste, setResultadoTeste] = useState<any | null>(null)
  // Teste por LINK: o usuário cola a URL da notícia e a bancada usa ELA em vez
  // da mais recente. O hook /teste/por_link só resolve a origem (valida, lê a
  // página, grava a notícia) — a geração continua sendo a rota de bancada.
  const [linkTeste, setLinkTeste] = useState('')
  const [gerandoLink, setGerandoLink] = useState(false)
  // Busca de notícias no clique: roda antes do disparo/geração. Os botões
  // continuam soberanos — nunca ficam disabled, muda só o rótulo.
  const [capturando, setCapturando] = useState(false)
  // Progresso da montagem: cada briefing chama IA e leva alguns segundos.
  const [montando, setMontando] = useState('')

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

  // CAPTURA NO CLIQUE (regra do Carlos, v0.0.311): os dois botões soberanos
  // buscam notícias novas nas fontes ANTES de gerar, mesmo com a captura
  // agendada pausada. Falhou ou não achou nada? Avisa e segue com o que existe.
  async function capturarNoClique(): Promise<Captura | null> {
    setCapturando(true)
    try {
      const c: any = await pb.send('/backend/v1/captura/noticias', {
        method: 'POST',
        body: { cliente: clienteId },
      })
      const novas = c?.total ?? 0
      if (novas > 0) {
        toast({
          title: `Busca concluída: ${novas} notícia(s) nova(s)`,
          description: c?.mensagem || 'Seguindo o fluxo com as notícias novas.',
        })
      } else if (c?.mensagem) {
        toast({
          title:
            novas === 0 && c.ok !== false
              ? 'Nenhuma notícia nova encontrada'
              : 'Busca não completou',
          description: `${c.mensagem} Seguindo com as notícias existentes.`,
        })
      } else {
        toast({
          title: 'Nenhuma notícia nova encontrada',
          description: 'Seguindo com as notícias existentes.',
        })
      }
      return c
    } catch {
      toast({
        title: 'Busca de notícias falhou',
        description: 'Seguindo o fluxo com as notícias existentes.',
      })
      return null
    } finally {
      setCapturando(false)
    }
  }

  async function disparar() {
    if (rodando) {
      toast({ title: 'Já está rodando', description: 'Espere o disparo atual terminar.' })
      return
    }
    if (!clienteId) {
      toast({
        title: 'Não rodou',
        description: 'Nenhum cliente próprio encontrado. Cadastre-o na Configuração.',
      })
      return
    }
    setRodando(true)
    setResultado(null)
    try {
      // Busca notícias nas fontes antes de rodar o motor.
      const capt = await capturarNoClique()
      if (capt?.fontes_com_erro && capt.fontes_com_erro.length > 0) {
        toast({
          title: 'Fonte que não respondeu',
          description: capt.fontes_com_erro.join(', '),
        })
      }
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

  // Um criativo de cada tipo, a partir da notícia mais recente. O motor normal
  // decide o formato pelo CANAL — então Reel e estático nunca saíam. Este
  // caminho existe para o Carlos ver como cada montagem fica.
  async function testarUmDeCada() {
    if (!clienteId) {
      toast({
        title: 'Não gerou',
        description: 'Nenhum cliente próprio encontrado. Cadastre-o na Configuração.',
      })
      return
    }
    if (gerandoTeste) {
      toast({ title: 'Já está gerando', description: 'Espere a geração atual terminar.' })
      return
    }
    setGerandoTeste(true)
    setResultadoTeste(null)
    try {
      // Busca notícias nas fontes antes de gerar os criativos de teste.
      await capturarNoClique()
      const r: any = await pb.send('/backend/v1/teste/um_por_tipo', {
        method: 'POST',
        body: { cliente: clienteId },
      })
      setResultadoTeste(r)

      // NÃO monta as instruções aqui. Decisão do Carlos (29/11): instruções só
      // se geram por escolha dele, no card. O teste cria os rascunhos e ele
      // abre o que quiser ver, clicando em "Gerar instruções de IA".
      const criados = r?.criados || []

      toast({
        title: r.ok ? 'Teste gerado' : 'Não gerou',
        description: r.ok
          ? `${criados.length} criativo(s) criado(s). Abra Aprovar e clique em "Gerar instruções de IA" no que quiser ver.`
          : r.mensagem || 'Veja o detalhe abaixo.',
      })
    } catch (err: any) {
      const msg = err?.response?.message || 'O servidor devolveu erro.'
      toast({ title: 'Falhou', description: msg })
    } finally {
      setMontando('')
      setGerandoTeste(false)
    }
  }

  // Teste a partir de um link colado. Mesmo caminho da bancada ("um de cada"):
  // primeiro lê/valida a notícia pelo link, depois gera um criativo de cada
  // tipo ativo a partir DELA — rascunho em Aprovar, marcado como teste.
  async function testarPorLink() {
    if (!clienteId) {
      toast({
        title: 'Não gerou',
        description: 'Nenhum cliente próprio encontrado. Cadastre-o na Configuração.',
      })
      return
    }
    if (gerandoLink) {
      toast({ title: 'Já está gerando', description: 'Espere a geração atual terminar.' })
      return
    }
    const link = linkTeste.trim()
    if (!/^https?:\/\/[^\s]+\.[^\s]+/i.test(link)) {
      toast({
        title: 'Link inválido',
        description: 'Cole o endereço completo da notícia, começando com http:// ou https://.',
      })
      return
    }
    setGerandoLink(true)
    setResultadoTeste(null)
    try {
      // Lê a notícia do link (valida, extrai título e texto, grava ou reutiliza).
      const leitura: any = await pb.send('/backend/v1/teste/por_link', {
        method: 'POST',
        body: { cliente: clienteId, link },
      })
      // Mesma rota do "Gerar um de cada", agora apontando para a notícia do link.
      const r: any = await pb.send('/backend/v1/teste/um_por_tipo', {
        method: 'POST',
        body: { cliente: clienteId, noticia: leitura.noticia_id },
      })
      setResultadoTeste(r)
      const criados = r?.criados || []
      if (r.ok) {
        toast({
          title: 'Teste gerado',
          description: `${criados.length} criativo(s) a partir da notícia do link. Estão em Aprovar, marcados como teste.`,
        })
      } else {
        toast({ title: 'Não gerou', description: r.mensagem || 'Veja o detalhe abaixo.' })
      }
    } catch (err: any) {
      const msg = err?.response?.message || 'Não consegui ler a notícia desse link.'
      toast({ title: 'Falhou', description: msg })
    } finally {
      setGerandoLink(false)
    }
  }

  async function apagarTestes() {
    if (!clienteId) return
    setLimparTeste(true)
    try {
      const r: any = await pb.send('/backend/v1/teste/limpar', {
        method: 'POST',
        body: { cliente: clienteId },
      })
      setResultadoTeste(null)
      toast({
        title: 'Testes apagados',
        description: `${r.apagados || 0} criativo(s) de teste removido(s).`,
      })
    } catch {
      toast({ title: 'Não consegui apagar' })
    } finally {
      setLimparTeste(false)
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
          <Button size="lg" className="w-full sm:w-auto">
            <Play className="h-4 w-4 mr-2" />
            {rodando
              ? 'Rodando… pode levar até um minuto'
              : capturando
                ? 'Buscando notícias nas fontes…'
                : 'Disparar agora'}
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

      <Card className="border-brand/40">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <FlaskConical className="h-4 w-4" />
            Testar um de cada tipo
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          {/* TESTE POR LINK (antes de "Limpar testes", pedido do Carlos): cola a
             URL da notícia e a bancada gera os criativos a partir dela. */}
          <div className="space-y-1.5">
            <Label htmlFor="link-noticia-teste" className="text-xs">
              Gerar teste a partir de um link
            </Label>
            <div className="flex flex-wrap gap-2">
              <Input
                id="link-noticia-teste"
                type="url"
                inputMode="url"
                placeholder="https://… cole aqui o link da notícia"
                value={linkTeste}
                onChange={(e) => setLinkTeste(e.target.value)}
                className="h-9 max-w-md flex-1"
                autoComplete="off"
              />
              <Button
                onClick={testarPorLink}
                variant="outline"
                size="sm"
                className="h-9"
                disabled={gerandoLink || linkTeste.trim() === ''}
              >
                <Link2 className="h-3.5 w-3.5 mr-1.5" />
                {gerandoLink ? 'Lendo a notícia e gerando…' : 'Gerar do link'}
              </Button>
            </div>
            <p className="text-[11px]">
              Cola o link de uma notícia e gera um criativo de cada tipo a partir dela, igual ao
              &quot;Gerar um de cada&quot;. Não coleta, não publica e não consome o limite do dia.
            </p>
          </div>

          <p className="text-xs leading-relaxed">
            Gera <strong>um criativo de cada tipo ativo</strong> a partir da notícia mais recente,
            cada um com a montagem do seu tipo. O disparo normal decide o formato pelo canal — então
            Reel e estático nunca saem por ele. É por aqui que você vê todos.
          </p>
          <p className="text-xs">
            Não coleta notícia nova, não publica e não consome o limite do dia. Os criativos ficam
            em <strong>Aprovar</strong> marcados como teste.
          </p>

          <div className="flex flex-wrap gap-2">
            <Button onClick={testarUmDeCada} variant="outline" size="sm">
              <FlaskConical className="h-3.5 w-3.5 mr-1.5" />
              {montando
                ? montando
                : gerandoTeste
                  ? 'Gerando…'
                  : capturando
                    ? 'Buscando notícias…'
                    : 'Gerar um de cada'}
            </Button>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" size="sm" disabled={limparTeste}>
                  <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                  Limpar testes
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Apagar os criativos de teste?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Remove só o que foi gerado como teste. O que você aprovou de verdade não é
                    tocado.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={apagarTestes}>Apagar</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>

          {resultadoTeste && (
            <div className="space-y-2 rounded border bg-secondary/50 p-2">
              <p className="text-[11px] text-muted-foreground">
                Notícia usada: <strong>{resultadoTeste.noticia?.titulo}</strong>
              </p>
              {(resultadoTeste.criados || []).map((c: any) => (
                <div key={c.id} className="flex items-center gap-2 flex-wrap text-[11px]">
                  <Badge variant="outline" className="font-normal capitalize">
                    {c.tipo}
                  </Badge>
                  <span className="text-muted-foreground">
                    {c.saida} · {c.canal}
                  </span>
                  <span className="text-muted-foreground">· {c.origem_texto}</span>
                </div>
              ))}
              {(resultadoTeste.erros || []).length > 0 && (
                <div className="space-y-1 pt-1">
                  <p className="text-[11px] font-medium text-amber-800">Ficou de fora:</p>
                  {resultadoTeste.erros.map((e: string, i: number) => (
                    <p key={i} className="text-[11px] text-amber-900">
                      · {e}
                    </p>
                  ))}
                </div>
              )}
              {(resultadoTeste.criados || []).length > 0 && (
                <p className="text-[11px] text-muted-foreground pt-1">
                  Abra <strong>Aprovar</strong> e expanda o briefing de cada um para ver a montagem.
                </p>
              )}
              {/* Conserto dos cards que nasceram sem montagem. */}
              <div className="pt-1">
                <Button
                  variant="link"
                  size="sm"
                  className="h-auto p-0 text-[11px]"
                  onClick={async () => {
                    try {
                      const r: any = await pb.send('/backend/v1/teste/pendentes', {
                        method: 'POST',
                        body: { cliente: clienteId },
                      })
                      const lista = r?.pendentes || []
                      if (lista.length === 0) {
                        toast({ title: 'Nada pendente', description: 'Todos já têm briefing.' })
                        return
                      }
                      let ok = 0
                      const falhas: string[] = []
                      for (let i = 0; i < lista.length; i++) {
                        const item = lista[i]
                        setMontando(`Montando ${item.formato} (${i + 1}/${lista.length})…`)
                        try {
                          await pb.send('/backend/v1/briefing/gerar', {
                            method: 'POST',
                            body: { variante: item.id },
                          })
                          ok++
                        } catch {
                          falhas.push(item.formato)
                        }
                      }
                      toast({
                        title: 'Montagem concluída',
                        description:
                          falhas.length === 0
                            ? `${ok} briefing(s) montado(s).`
                            : `${ok} montado(s), ${falhas.length} falhou(aram): ${falhas.join(', ')}`,
                      })
                    } catch {
                      toast({ title: 'Não consegui montar' })
                    } finally {
                      setMontando('')
                    }
                  }}
                  disabled={!!montando}
                >
                  Card aparecendo sem briefing? Montar todos que faltam
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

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
