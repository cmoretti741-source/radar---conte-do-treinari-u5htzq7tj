import { useEffect, useMemo, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/hooks/use-toast'
import { EditorGabarito } from '@/components/config/EditorGabarito'
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  XCircle,
} from 'lucide-react'

type Registro = Record<string, any>

const NIVEL_ROTULO: Record<string, string> = {
  '1': 'Adaptador pronto',
  '2': 'HTTP genérico',
  '3': 'Integração específica',
}

const TESTE_ROTULO: Record<string, { texto: string; cor: string }> = {
  nao_testado: { texto: 'não testado', cor: 'text-amber-700' },
  ok: { texto: 'testado', cor: 'text-emerald-700' },
  falhou: { texto: 'falhou', cor: 'text-destructive' },
}

export default function Motores() {
  const { toast } = useToast()
  const [aba, setAba] = useState('provedores')

  const [acoes, setAcoes] = useState<Registro[]>([])
  const [provedores, setProvedores] = useState<Registro[]>([])
  const [matriz, setMatriz] = useState<Registro[]>([])
  const [padroes, setPadroes] = useState<Registro[]>([])
  const [tipos, setTipos] = useState<Registro[]>([])
  const [clienteId, setClienteId] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [erroCarga, setErroCarga] = useState('')
  const [erroAcoes, setErroAcoes] = useState('')

  // diálogo de provedor
  const [formAberto, setFormAberto] = useState(false)
  const [editando, setEditando] = useState<Registro | null>(null)
  const [nome, setNome] = useState('')
  const [nivel, setNivel] = useState('2')
  const [chaveRef, setChaveRef] = useState('')
  const [ativo, setAtivo] = useState(true)
  const [observacao, setObservacao] = useState('')
  const [salvando, setSalvando] = useState(false)

  // diálogo de ações do provedor
  const [acoesAberto, setAcoesAberto] = useState(false)
  const [provedorEmFoco, setProvedorEmFoco] = useState<Registro | null>(null)
  const [mapaAcoes, setMapaAcoes] = useState<Record<string, boolean>>({})
  const [modeloPadrao, setModeloPadrao] = useState<Record<string, string>>({})
  const [exigePessoa, setExigePessoa] = useState<Record<string, boolean>>({})
  const [salvandoAcoes, setSalvandoAcoes] = useState(false)

  // diálogo do papel por tipo
  const [tipoAberto, setTipoAberto] = useState(false)
  const [tipoEmFoco, setTipoEmFoco] = useState<Registro | null>(null)
  const [mapaPapeis, setMapaPapeis] = useState<Record<string, string>>({})
  const [salvandoPapel, setSalvandoPapel] = useState(false)

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function carregar() {
    setCarregando(true)
    setErroCarga('')
    try {
      let cl: Registro[] = []
      try {
        cl = await pb.collection('clientes').getFullList({ filter: 'tipo = "proprio"' })
        if (cl.length > 0) setClienteId(cl[0].id)
      } catch {
        /* segue sem cliente nos que não exigem */
      }

      const [a, p, m, t] = await Promise.all([
        pb.collection('acoes_midia').getFullList({ requestKey: null }),
        pb.collection('provedores').getFullList({ requestKey: null }),
        pb.collection('provedor_acao').getFullList({ requestKey: null }),
        pb.collection('tipos_criativo').getFullList({ requestKey: null }),
      ])
      setAcoes([...a].sort((x: any, y: any) => (x.ordem || 0) - (y.ordem || 0)))
      setProvedores([...p].sort((x: any, y: any) => String(x.nome).localeCompare(String(y.nome))))
      setMatriz(m)
      setTipos([...t].sort((x: any, y: any) => String(x.nome).localeCompare(String(y.nome))))

      if (cl.length > 0) {
        const pd = await pb
          .collection('provedor_acao_padrao')
          .getFullList({ filter: `cliente = "${cl[0].id}"`, requestKey: null })
        setPadroes(pd)
      }
    } catch (err: any) {
      setErroCarga(err?.response?.message || err?.message || 'O servidor recusou a consulta.')
    } finally {
      setCarregando(false)
    }
  }

  // ------------------------------------------------------------- provedor
  function abrirNovo() {
    setEditando(null)
    setNome('')
    setNivel('2')
    setChaveRef('')
    setAtivo(true)
    setObservacao('')
    setFormAberto(true)
  }

  function abrirEdicao(p: Registro) {
    setEditando(p)
    setNome(p.nome || '')
    setNivel(String(p.nivel || '2'))
    setChaveRef(p.chave_ref || '')
    setAtivo(!!p.ativo)
    setObservacao(p.observacao || '')
    setFormAberto(true)
  }

  async function salvarProvedor() {
    if (!nome.trim()) {
      toast({ title: 'Falta o nome', description: 'Dê um nome ao provedor.' })
      return
    }
    // Chave é referência a segredo, nunca o valor. Recusa o que parece chave.
    const pareceChave = /(sk-|key_|token|secret|AIza|Bearer\s)/i.test(chaveRef)
    if (pareceChave) {
      toast({
        title: 'Isso parece uma chave, não um nome',
        description:
          'Aqui vai o NOME do segredo (ex.: CHAVE_PROVEDOR_X), nunca o valor. Segredo no cadastro vira incidente.',
      })
      return
    }

    setSalvando(true)
    try {
      const corpo: Registro = {
        nome: nome.trim(),
        nivel,
        ativo,
        chave_ref: chaveRef.trim().toUpperCase(),
        observacao: observacao.trim(),
      }
      if (editando) {
        await pb.collection('provedores').update(editando.id, corpo)
        toast({ title: 'Alterado', description: 'O provedor foi atualizado.' })
      } else {
        await pb.collection('provedores').create(corpo)
        toast({
          title: 'Provedor criado',
          description: 'Agora declare quais ações ele executa.',
        })
      }
      setFormAberto(false)
      await carregar()
    } catch (err: any) {
      toast({
        title: 'Não salvou',
        description: err?.response?.message || err?.message || 'Tente de novo.',
      })
    } finally {
      setSalvando(false)
    }
  }

  async function apagarProvedor(p: Registro) {
    if (
      !confirm(`Apagar o provedor "${p.nome}"? As peças já geradas por ele continuam no histórico.`)
    )
      return
    try {
      await pb.collection('provedores').delete(p.id)
      toast({ title: 'Apagado' })
      await carregar()
    } catch (err: any) {
      toast({ title: 'Não apagou', description: err?.response?.message || 'Tente de novo.' })
    }
  }

  function nomeDoProvedor(id: string) {
    return provedores.find((p) => p.id === id)?.nome || '—'
  }

  function nomeDaAcao(id: string) {
    return acoes.find((a) => a.id === id)?.nome || '—'
  }

  // ------------------------------------------------------------- matriz
  function abrirAcoes(p: Registro) {
    setProvedorEmFoco(p)
    const m: Record<string, boolean> = {}
    const mod: Record<string, string> = {}
    const pes: Record<string, boolean> = {}
    acoes.forEach((a) => {
      const achado = matriz.find((x) => x.provedor === p.id && x.acao === a.id)
      m[a.id] = !!(achado && achado.suporta)
      mod[a.id] = achado?.modelo_padrao || ''
      pes[a.id] = !!(achado && achado.exige_pessoa_real)
    })
    setMapaAcoes(m)
    setModeloPadrao(mod)
    setExigePessoa(pes)
    setAcoesAberto(true)
  }

  async function salvarAcoes() {
    if (!provedorEmFoco) return
    setSalvandoAcoes(true)
    try {
      for (const a of acoes) {
        const existente = matriz.find((x) => x.provedor === provedorEmFoco.id && x.acao === a.id)
        const suporta = !!mapaAcoes[a.id]
        if (existente) {
          // Não apaga o registro: só muda o que o dono tocou. O 'testado'
          // continua valendo enquanto o suporte não mudar de estado.
          const mudouSuporte = !!existente.suporta !== suporta
          await pb.collection('provedor_acao').update(existente.id, {
            suporta,
            modelo_padrao: modeloPadrao[a.id] || '',
            exige_pessoa_real: !!exigePessoa[a.id],
            testado: mudouSuporte ? 'nao_testado' : existente.testado,
          })
        } else if (suporta) {
          await pb.collection('provedor_acao').create({
            provedor: provedorEmFoco.id,
            acao: a.id,
            suporta: true,
            modelo_padrao: modeloPadrao[a.id] || '',
            exige_pessoa_real: !!exigePessoa[a.id],
            testado: 'nao_testado',
          })
        }
      }
      toast({ title: 'Ações salvas', description: 'A matriz de capacidade foi atualizada.' })
      setAcoesAberto(false)
      await carregar()
    } catch (err: any) {
      toast({
        title: 'Não salvou',
        description: err?.response?.message || err?.message || 'Tente de novo.',
      })
    } finally {
      setSalvandoAcoes(false)
    }
  }

  // ------------------------------------------------------------- padrão
  async function definirPadrao(acaoId: string, provedorId: string) {
    if (!clienteId) {
      toast({ title: 'Sem cliente ativo', description: 'Não achei o cliente para vincular.' })
      return
    }
    try {
      const existente = padroes.find((p) => p.acao === acaoId)
      if (provedorId === '__nenhum__') {
        if (existente) await pb.collection('provedor_acao_padrao').delete(existente.id)
        toast({ title: 'Padrão removido' })
      } else if (existente) {
        await pb.collection('provedor_acao_padrao').update(existente.id, {
          provedor: provedorId,
          ativo: true,
        })
        toast({ title: 'Padrão alterado' })
      } else {
        await pb.collection('provedor_acao_padrao').create({
          cliente: clienteId,
          acao: acaoId,
          provedor: provedorId,
          ativo: true,
        })
        toast({ title: 'Padrão definido' })
      }
      await carregar()
    } catch (err: any) {
      toast({
        title: 'Não salvou',
        description: err?.response?.message || err?.message || 'Tente de novo.',
      })
    }
  }

  // ------------------------------------------------------------- papéis
  function abrirPapeis(t: Registro) {
    setTipoEmFoco(t)
    const atual = t.midia_por_papel || {}
    const mapa: Record<string, string> = {}
    String(t.papeis || '')
      .split(',')
      .map((p: string) => p.trim())
      .filter(Boolean)
      .forEach((papel: string) => {
        // procura por chave normalizada
        const alvo = papel
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '')
        let valor = ''
        Object.keys(atual).forEach((k) => {
          const kk = String(k)
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]/g, '')
          if (kk === alvo) valor = String(atual[k] || '')
        })
        mapa[papel] = valor
      })
    setMapaPapeis(mapa)
    setTipoAberto(true)
  }

  async function salvarPapeis() {
    if (!tipoEmFoco) return
    setSalvandoPapel(true)
    try {
      await pb.collection('tipos_criativo').update(tipoEmFoco.id, {
        midia_por_papel: mapaPapeis,
      })
      toast({
        title: 'Ações do tipo salvas',
        description: 'Papel vazio é tipográfico — e tipográfico não é pendência.',
      })
      setTipoAberto(false)
      await carregar()
    } catch (err: any) {
      toast({
        title: 'Não salvou',
        description: err?.response?.message || err?.message || 'Tente de novo.',
      })
    } finally {
      setSalvandoPapel(false)
    }
  }

  // ------------------------------------------------------------- derivados
  const provedoresQueSuportam = useMemo(() => {
    const m: Record<string, Registro[]> = {}
    acoes.forEach((a) => {
      m[a.id] = matriz
        .filter((x) => x.acao === a.id && x.suporta)
        .map((x) => provedores.find((p) => p.id === x.provedor))
        .filter((p): p is Registro => !!p && !!p.ativo)
    })
    return m
  }, [acoes, matriz, provedores])

  // Linhas de provedor × ação que têm gabarito editável (só as que declaram
  // suportar: gabarito de ação não declarada não é usado pelo adaptador).
  const linhasGabarito = matriz.filter((x) => !!x.suporta)

  const padraoPorAcao = useMemo(() => {
    const m: Record<string, Registro> = {}
    padroes.forEach((p) => (m[p.acao] = p))
    return m
  }, [padroes])

  function acoesDoProvedor(p: Registro) {
    return matriz.filter((x) => x.provedor === p.id && x.suporta).length
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Motores de mídia</h2>
        <p className="text-sm text-muted-foreground">
          Onde cada tipo de mídia é gerado. O sistema não conhece provedor por nome: ele conhece
          ações, e este cadastro diz quem executa cada uma.
        </p>
      </div>

      {carregando && <p className="text-sm text-muted-foreground">Carregando…</p>}

      {!carregando && erroCarga && (
        <Alert variant="destructive">
          <XCircle className="h-4 w-4" />
          <AlertTitle>Não carregou</AlertTitle>
          <AlertDescription>{erroCarga}</AlertDescription>
        </Alert>
      )}

      {!carregando && !erroCarga && (
        <Tabs value={aba} onValueChange={setAba}>
          <TabsList>
            <TabsTrigger value="provedores">
              <Cpu className="mr-1 h-4 w-4" /> Provedores
            </TabsTrigger>
            <TabsTrigger value="padroes">
              <CheckCircle2 className="mr-1 h-4 w-4" /> Onde gerar o quê
            </TabsTrigger>
            <TabsTrigger value="tipos">
              <Layers className="mr-1 h-4 w-4" /> Ações por papel
            </TabsTrigger>
            <TabsTrigger value="gabaritos">
              <Cpu className="mr-1 h-4 w-4" /> Gabaritos
            </TabsTrigger>
          </TabsList>

          {/* ============================================ PROVEDORES */}
          <TabsContent value="provedores" className="space-y-4">
            <div className="flex justify-end">
              <Button onClick={abrirNovo} size="sm">
                <Plus className="mr-1 h-4 w-4" /> Incluir provedor
              </Button>
            </div>

            {provedores.length === 0 && (
              <Card>
                <CardContent className="p-8 text-center text-sm text-muted-foreground">
                  Nenhum provedor cadastrado. Inclua um para o sistema poder gerar mídia.
                </CardContent>
              </Card>
            )}

            <div className="grid gap-3 md:grid-cols-2">
              {provedores.map((p) => {
                const n = acoesDoProvedor(p)
                return (
                  <Card key={p.id}>
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <CardTitle className="text-base">{p.nome}</CardTitle>
                          <div className="mt-1 flex flex-wrap gap-1">
                            <Badge variant="outline" className="text-[11px]">
                              {NIVEL_ROTULO[String(p.nivel)] || p.nivel}
                            </Badge>
                            <Badge
                              variant={p.ativo ? 'default' : 'secondary'}
                              className="text-[11px]"
                            >
                              {p.ativo ? 'ativo' : 'inativo'}
                            </Badge>
                            <Badge
                              variant={p.chave_ref ? 'outline' : 'destructive'}
                              className="text-[11px]"
                            >
                              {p.chave_ref ? 'chave configurada' : 'sem chave'}
                            </Badge>
                          </div>
                        </div>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" onClick={() => abrirEdicao(p)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => apagarProvedor(p)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-2 text-sm">
                      <div className="text-muted-foreground">
                        {n === 0
                          ? 'Nenhuma ação declarada — este provedor não será oferecido.'
                          : `${n} ação(ões) declarada(s).`}
                      </div>
                      {p.observacao && (
                        <div className="text-xs text-muted-foreground">{p.observacao}</div>
                      )}
                      <Button variant="outline" size="sm" onClick={() => abrirAcoes(p)}>
                        Declarar ações
                      </Button>
                    </CardContent>
                  </Card>
                )
              })}
            </div>

            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>O nome do app não existe no código</AlertTitle>
              <AlertDescription>
                Cadastrar aqui não faz o sistema chamar um provedor que nunca teve adaptador
                escrito. Nível 1 (adaptador pronto) e nível 2 (HTTP genérico) funcionam pelo
                cadastro. Nível 3 exige adaptador — é limite técnico, não falha de desenho.
              </AlertDescription>
            </Alert>
          </TabsContent>

          {/* ============================================ PADRÕES */}
          <TabsContent value="padroes" className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Qual provedor atende cada ação quando o tipo de criativo não aponta outro. Fica por
              cliente.
            </p>

            <Card>
              <CardContent className="divide-y p-0">
                {acoes.length === 0 && (
                  <div className="p-8 text-center text-sm text-muted-foreground">
                    Nenhuma ação cadastrada.
                  </div>
                )}
                {acoes.map((a) => {
                  const capazes = provedoresQueSuportam[a.id] || []
                  const atual = padraoPorAcao[a.id]
                  return (
                    <div
                      key={a.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-4"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium">{a.nome}</div>
                        <div className="text-xs text-muted-foreground">
                          {a.descricao || a.chave} · saída: {a.tipo_saida}
                        </div>
                        {capazes.length === 0 && (
                          <div className="mt-1 text-xs text-destructive">
                            Nenhum provedor declarou esta ação. Nenhuma peça que a peça vai gerar.
                          </div>
                        )}
                      </div>
                      <div className="w-64">
                        <Select
                          value={atual ? atual.provedor : '__nenhum__'}
                          onValueChange={(v) => definirPadrao(a.id, v)}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="sem provedor" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__nenhum__">Sem provedor</SelectItem>
                            {capazes.map((p) => (
                              <SelectItem key={p.id} value={p.id}>
                                {p.nome}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  )
                })}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ============================================ TIPOS */}
          <TabsContent value="tipos" className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Para cada papel da peça, qual ação de mídia ele pede. Papel vazio é tipográfico — e
              tipográfico não é pendência. É aqui que o formato do Reel se escolhe.
            </p>

            <div className="grid gap-3 md:grid-cols-2">
              {tipos.map((t) => {
                const mapa = t.midia_por_papel || {}
                const comMidia = Object.keys(mapa).filter(
                  (k) => String(mapa[k] || '') !== '',
                ).length
                return (
                  <Card key={t.id}>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">{t.nome}</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2 text-sm">
                      <div className="text-muted-foreground">
                        {comMidia} papel(éis) com mídia · saída {t.saida || '—'}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {String(t.papeis || '')
                          .split(',')
                          .map((p: string) => p.trim())
                          .filter(Boolean)
                          .map((papel: string) => {
                            const alvo = papel
                              .normalize('NFD')
                              .replace(/[\u0300-\u036f]/g, '')
                              .toLowerCase()
                              .replace(/[^a-z0-9]/g, '')
                            let acaoChave = ''
                            Object.keys(mapa).forEach((k) => {
                              const kk = String(k)
                                .normalize('NFD')
                                .replace(/[\u0300-\u036f]/g, '')
                                .toLowerCase()
                                .replace(/[^a-z0-9]/g, '')
                              if (kk === alvo) acaoChave = String(mapa[k] || '')
                            })
                            const nomeAcao = acoes.find((a) => a.chave === acaoChave)?.nome || ''
                            return (
                              <Badge
                                key={papel}
                                variant={acaoChave ? 'default' : 'outline'}
                                className="text-[11px]"
                              >
                                {papel}
                                {acaoChave ? ` · ${nomeAcao || acaoChave}` : ''}
                              </Badge>
                            )
                          })}
                      </div>
                      <Button variant="outline" size="sm" onClick={() => abrirPapeis(t)}>
                        Editar ações deste tipo
                      </Button>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          </TabsContent>

          {/* ============================================ GABARITOS */}
          <TabsContent value="gabaritos" className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Como cada provedor é chamado: endereço, método, corpo e por onde vem o resultado. É
              isto que permite trocar de fornecedor sem publicar código. Chave e token nunca entram
              aqui — só o marcador que o sistema troca na hora da chamada.
            </p>

            {linhasGabarito.length === 0 && (
              <Card>
                <CardContent className="p-8 text-center text-sm text-muted-foreground">
                  Nenhuma ação declarada com provedor ainda. Declare em “Declarar ações” e volte
                  aqui.
                </CardContent>
              </Card>
            )}

            <div className="grid gap-3">
              {linhasGabarito.map((l) => (
                <EditorGabarito
                  key={l.id}
                  linha={l}
                  nomeProvedor={nomeDoProvedor(l.provedor)}
                  nomeAcao={nomeDaAcao(l.acao)}
                  onSalvo={carregar}
                />
              ))}
            </div>
          </TabsContent>
        </Tabs>
      )}

      {/* ============================================ diálogo provedor */}
      <Dialog open={formAberto} onOpenChange={setFormAberto}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editando ? 'Editar provedor' : 'Incluir provedor'}</DialogTitle>
            <DialogDescription>
              Nome e nível. A chave aqui é o NOME do segredo no Skip, nunca o valor.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Nome</Label>
              <Input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: meu-provedor-de-imagem"
              />
            </div>

            <div className="space-y-1">
              <Label>Nível</Label>
              <Select value={nivel} onValueChange={setNivel}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1 — Adaptador pronto</SelectItem>
                  <SelectItem value="2">2 — HTTP genérico</SelectItem>
                  <SelectItem value="3">3 — Integração específica</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {nivel === '1' &&
                  'O sistema já sabe chamar este provedor. Basta informar o nome do segredo.'}
                {nivel === '2' &&
                  'Você preenche endereço, método e corpo. O sistema monta a chamada — sem código.'}
                {nivel === '3' &&
                  'Exige adaptador escrito. Pode cadastrar, mas ele fica marcado como sem adaptador e não é oferecido.'}
              </p>
            </div>

            <div className="space-y-1">
              <Label>Nome do segredo (variável de ambiente)</Label>
              <Input
                value={chaveRef}
                onChange={(e) => setChaveRef(e.target.value.toUpperCase())}
                placeholder="CHAVE_PROVEDOR_X"
              />
              <p className="text-xs text-muted-foreground">
                Deixe vazio se o provedor não usa chave. Nunca cole a chave aqui.
              </p>
            </div>

            <div className="flex items-center justify-between rounded-md border p-3">
              <div>
                <div className="text-sm font-medium">Ativo</div>
                <div className="text-xs text-muted-foreground">
                  Inativo não aparece como opção na geração.
                </div>
              </div>
              <Switch checked={ativo} onCheckedChange={setAtivo} />
            </div>

            <div className="space-y-1">
              <Label>Observação</Label>
              <Textarea
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                rows={2}
                placeholder="O que este provedor faz bem, o que não faz."
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setFormAberto(false)}>
              Cancelar
            </Button>
            <Button onClick={salvarProvedor} disabled={salvando}>
              {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ============================================ diálogo ações */}
      <Dialog open={acoesAberto} onOpenChange={setAcoesAberto}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>O que {provedorEmFoco?.nome} sabe fazer</DialogTitle>
            <DialogDescription>
              Marcar aqui é declarar capacidade. Só combinação testada com sucesso vira padrão.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            {acoes.map((a) => (
              <div key={a.id} className="rounded-md border p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{a.nome}</div>
                    <div className="text-xs text-muted-foreground">
                      {a.descricao || a.chave} · saída: {a.tipo_saida}
                    </div>
                  </div>
                  <Switch
                    checked={!!mapaAcoes[a.id]}
                    onCheckedChange={(v) => setMapaAcoes((m) => ({ ...m, [a.id]: v }))}
                  />
                </div>

                {mapaAcoes[a.id] && (
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Modelo padrão (opcional)</Label>
                      <Input
                        value={modeloPadrao[a.id] || ''}
                        onChange={(e) => setModeloPadrao((m) => ({ ...m, [a.id]: e.target.value }))}
                        placeholder="nome interno do modelo"
                      />
                    </div>
                    <div className="flex items-end gap-2 pb-2">
                      <Switch
                        checked={!!exigePessoa[a.id]}
                        onCheckedChange={(v) => setExigePessoa((m) => ({ ...m, [a.id]: v }))}
                      />
                      <span className="text-xs text-muted-foreground">
                        Exige pessoa real (recusa origem sintética)
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setAcoesAberto(false)}>
              Cancelar
            </Button>
            <Button onClick={salvarAcoes} disabled={salvandoAcoes}>
              {salvandoAcoes ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar ações'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ============================================ diálogo papéis */}
      <Dialog open={tipoAberto} onOpenChange={setTipoAberto}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Ações de {tipoEmFoco?.nome}</DialogTitle>
            <DialogDescription>
              Cada papel aponta para uma ação, ou para nada. Vazio = tipográfico, não é pendência.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            {Object.keys(mapaPapeis).length === 0 && (
              <p className="text-sm text-muted-foreground">
                Este tipo não tem papéis cadastrados. Preencha o campo "Peças (na ordem)" em
                Configuração.
              </p>
            )}
            {Object.keys(mapaPapeis).map((papel) => (
              <div
                key={papel}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3"
              >
                <div className="text-sm font-medium">{papel}</div>
                <div className="w-64">
                  <Select
                    value={mapaPapeis[papel] || '__vazio__'}
                    onValueChange={(v) =>
                      setMapaPapeis((m) => ({ ...m, [papel]: v === '__vazio__' ? '' : v }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__vazio__">Tipográfico (sem mídia)</SelectItem>
                      {acoes.map((a) => (
                        <SelectItem key={a.id} value={a.chave}>
                          {a.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            ))}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setTipoAberto(false)}>
              Cancelar
            </Button>
            <Button onClick={salvarPapeis} disabled={salvandoPapel}>
              {salvandoPapel ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
