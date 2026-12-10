import { useEffect, useMemo, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { COLECOES, acharColecao, type CampoDef, type ColecaoDef } from '@/lib/crud'
import { ordenarCalendario } from '@/lib/calendario'
import { definirAtivoEmLote } from '@/lib/ativoEmLote'
import { ControleAtivoEmLote } from '@/components/config/ControleAtivoEmLote'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useToast } from '@/hooks/use-toast'
import { Pencil, Plus, Search, Trash2, AlertTriangle, ShieldCheck } from 'lucide-react'
import { GradeRedeTipos } from '@/components/config/GradeRedeTipos'
import { EditorReceita } from '@/components/config/EditorReceita'
import { EditorGeracaoImagem } from '@/components/config/EditorGeracaoImagem'
import { EditorBackup } from '@/components/config/EditorBackup'

type Registro = Record<string, any>

const ROTULO_OPCAO: Record<string, string> = {
  rss: 'RSS',
  pagina: 'Página',
  setor: 'Setor',
  economia: 'Economia',
  geral: 'Geral',
  instagram: 'Instagram',
  linkedin: 'LinkedIn',
  facebook: 'Facebook',
  youtube: 'YouTube',
  eu: 'eu',
  nos: 'nós',
  nao_disponivel: 'não disponível',
  pronto: 'pronto',
  segunda: 'Segunda',
  terca: 'Terça',
  quarta: 'Quarta',
  quinta: 'Quinta',
  sexta: 'Sexta',
  sabado: 'Sábado',
  domingo: 'Domingo',
  reel: 'Reel',
  carrossel: 'Carrossel',
  estatico: 'Estático',
  artigo: 'Artigo',
  prova: 'Prova',
  objecao: 'Objeção',
  autoridade: 'Autoridade',
}

function rotuloOpcao(v: string) {
  return ROTULO_OPCAO[v] || v
}

// Extrai o motivo EXATO que o PocketBase devolveu: a mensagem geral e, quando
// ha, o erro campo a campo (response.data). O objetivo e o usuario ler o
// motivo real no toast e embaixo do campo, nao um "Tente de novo" generico.
function motivoSalvamento(
  err: any,
  def: ColecaoDef,
): { texto: string; porCampo: Record<string, string> } {
  const porCampo: Record<string, string> = {}
  const data = err?.response?.data
  if (data && typeof data === 'object') {
    for (const [campo, detalhe] of Object.entries(data)) {
      const msg = (detalhe as any)?.message
      if (typeof msg === 'string' && msg) {
        const rotulo = def.campos.find((c) => c.nome === campo)?.rotulo || campo
        porCampo[campo] = msg
        porCampo[`__rotulo_${campo}`] = rotulo
      }
    }
  }

  const partes: string[] = []
  for (const [campo, msg] of Object.entries(porCampo)) {
    if (campo.startsWith('__rotulo_')) continue
    const rotulo = porCampo[`__rotulo_${campo}`] || campo
    partes.push(`${rotulo}: ${msg}`)
  }
  if (partes.length > 0) return { texto: partes.join(' · '), porCampo }

  const msgServidor = typeof err?.response?.message === 'string' ? err.response.message : ''
  if (msgServidor) return { texto: msgServidor, porCampo }

  return { texto: err?.message ? String(err.message) : 'Tente de novo.', porCampo }
}

export default function Config() {
  const { toast } = useToast()
  const [aba, setAba] = useState<string>('fontes')
  // Receita do tipo em edição (aba Tipos de criativo).
  const [receitaEmFoco, setReceitaEmFoco] = useState<Registro | null>(null)
  const [registros, setRegistros] = useState<Registro[]>([])
  const [carregando, setCarregando] = useState(true)
  const [busca, setBusca] = useState('')
  const [clienteId, setClienteId] = useState('')
  // Erro de carga tem que aparecer na tela. Antes a falha caia num catch que
  // so mostrava um toast e zerava a lista — a tela dizia "Nenhum registro
  // ainda", igual a um cadastro realmente vazio. Em 29/11 o Carlos viu isso e
  // concluiu que o cadastro tinha sumido, quando o que houve foi 400 no sort.
  const [erroCarga, setErroCarga] = useState('')
  // Liga/desliga em lote do campo ativo da secao inteira
  const [gravandoLote, setGravandoLote] = useState(false)

  // Formulario
  const [formAberto, setFormAberto] = useState(false)
  const [editando, setEditando] = useState<Registro | null>(null)
  const [valores, setValores] = useState<Record<string, any>>({})
  const [erros, setErros] = useState<Record<string, string>>({})
  const [salvando, setSalvando] = useState(false)

  // Exclusao
  const [apagando, setApagando] = useState<Registro | null>(null)
  const [dependentes, setDependentes] = useState<string[]>([])
  const [checandoDep, setChecandoDep] = useState(false)

  const def = acharColecao(aba) as ColecaoDef

  // Abas de EDITOR PRÓPRIO: nenhuma delas tem CRUD genérico, então a busca, a
  // lista e o "Novo" não devem aparecer. Antes só a geração de imagem estava
  // aqui; o Backup entrou em 10/12 com o mesmo desenho (registro único).
  const abaDeEditor = aba === 'geracao_imagem' || aba === 'backup'

  useEffect(() => {
    ;(async () => {
      try {
        const cl = await pb.collection('clientes').getFullList({ filter: 'tipo = "proprio"' })
        if (cl.length > 0) setClienteId(cl[0].id)
      } catch {
        /* sem cliente, as colecoes sem cliente ainda funcionam */
      }
    })()
  }, [])

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aba])

  async function carregar() {
    // Abas de editor próprio cuidam da própria carga: sem isto, `def` é
    // indefinido e a tela quebra ao abrir a aba.
    if (abaDeEditor) {
      setCarregando(false)
      return
    }
    setCarregando(true)
    setErroCarga('')
    try {
      // Sem sort aqui de proposito: ordenar no servidor por campo sem indice
      // derruba a consulta com 400 neste backend. Ordenamos em memoria, abaixo.
      const lista = await pb.collection(def.chave).getFullList({ requestKey: null })
      const ordenada = [...lista].sort((a, b) =>
        String(a[def.campoExibicao] || '').localeCompare(String(b[def.campoExibicao] || '')),
      )
      // Calendario: dia da semana (segunda a domingo) e depois horario.
      setRegistros(def.chave === 'calendario_publicacao' ? ordenarCalendario(lista) : ordenada)
    } catch (err: any) {
      const msg = err?.response?.message || err?.message || 'O servidor recusou a consulta.'
      setErroCarga(String(msg))
      setRegistros([])
    } finally {
      setCarregando(false)
    }
  }

  function abrirNovo() {
    const iniciais: Record<string, any> = {}
    def.campos.forEach((c) => {
      if (c.padrao !== undefined) iniciais[c.nome] = c.padrao
      else if (c.tipo === 'bool') iniciais[c.nome] = false
      else iniciais[c.nome] = ''
    })
    if (def.campoAtivo) iniciais[def.campoAtivo] = true
    setEditando(null)
    setValores(iniciais)
    setErros({})
    setFormAberto(true)
  }

  function abrirEdicao(r: Registro) {
    const iniciais: Record<string, any> = {}
    def.campos.forEach((c) => {
      iniciais[c.nome] = r[c.nome] ?? (c.tipo === 'bool' ? false : '')
    })
    setEditando(r)
    setValores(iniciais)
    setErros({})
    setFormAberto(true)
  }

  function validar(): boolean {
    const e: Record<string, string> = {}
    def.campos.forEach((c) => {
      if (!c.obrigatorio) return
      const v = valores[c.nome]
      if (v === undefined || v === null || String(v).trim() === '') {
        e[c.nome] = 'Campo obrigatório.'
      }
    })
    const campoUrl = def.campos.find((c) => c.tipo === 'url')
    if (campoUrl && valores[campoUrl.nome]) {
      const v = String(valores[campoUrl.nome]).trim()
      if (!/^https?:\/\/.+\..+/.test(v)) {
        e[campoUrl.nome] = 'Precisa começar com http:// ou https:// e ter um domínio.'
      }
    }
    setErros(e)
    return Object.keys(e).length === 0
  }

  async function salvar() {
    if (!validar()) return
    setSalvando(true)
    try {
      const corpo: Record<string, any> = {}
      def.campos.forEach((c) => {
        let v = valores[c.nome]
        if (c.tipo === 'number') {
          v = v === '' || v === null || v === undefined ? null : Number(v)
        }
        if (c.tipo === 'text' || c.tipo === 'textarea' || c.tipo === 'url') {
          v = typeof v === 'string' ? v.trim() : v
        }
        if (v !== '' && v !== null && v !== undefined) corpo[c.nome] = v
      })

      if (def.temCliente && !editando) {
        if (!clienteId) {
          toast({ title: 'Sem cliente ativo', description: 'Não achei o cliente para vincular.' })
          setSalvando(false)
          return
        }
        corpo.cliente = clienteId
      }

      if (editando) {
        await pb.collection(def.chave).update(editando.id, corpo)
        toast({ title: 'Alterado', description: `O ${def.singular} foi atualizado.` })
      } else {
        await pb.collection(def.chave).create(corpo)
        toast({ title: 'Criado', description: `Novo ${def.singular} cadastrado.` })
      }
      setFormAberto(false)
      await carregar()
    } catch (err: any) {
      const motivo = motivoSalvamento(err, def)
      setErros(motivo.porCampo)
      toast({ title: 'Não salvou', description: motivo.texto })
    } finally {
      setSalvando(false)
    }
  }

  async function prepararExclusao(r: Registro) {
    setApagando(r)
    setDependentes([])
    if (!def.dependentes || def.dependentes.length === 0) return
    setChecandoDep(true)
    const achados: string[] = []
    for (const d of def.dependentes) {
      try {
        const n = await pb
          .collection(d.colecao)
          .getList(1, 1, { filter: `${d.campo} = "${r.id}"`, requestKey: null })
        if (n.totalItems > 0) achados.push(`${n.totalItems} ${d.descricao}`)
      } catch {
        /* se a checagem falhar, nao bloqueia por engano */
      }
    }
    setDependentes(achados)
    setChecandoDep(false)
  }

  async function confirmarExclusao() {
    if (!apagando) return
    try {
      await pb.collection(def.chave).delete(apagando.id)
      toast({ title: 'Apagado', description: `O ${def.singular} foi removido.` })
      setApagando(null)
      await carregar()
    } catch {
      toast({
        title: 'Não consegui apagar',
        description: 'Pode haver registro ligado a este. Use Desativar em vez de apagar.',
      })
      setApagando(null)
    }
  }

  async function alternarAtivo(r: Registro, v: boolean) {
    if (!def.campoAtivo) return
    try {
      await pb.collection(def.chave).update(r.id, { [def.campoAtivo]: v })
      setRegistros((atual) =>
        atual.map((x) => (x.id === r.id ? { ...x, [def.campoAtivo as string]: v } : x)),
      )
    } catch {
      toast({ title: 'Não consegui salvar' })
    }
  }

  async function aplicarAtivoEmLote(valor: boolean) {
    if (!def.campoAtivo || gravandoLote) return
    const campo = def.campoAtivo
    const ids = registros.filter((r) => !!r[campo] !== valor).map((r) => r.id as string)
    if (ids.length === 0) return
    setGravandoLote(true)
    try {
      const { gravados, falhas } = await definirAtivoEmLote(def.chave, campo, ids, valor)
      const feitos = new Set(gravados)
      setRegistros((atual) => atual.map((x) => (feitos.has(x.id) ? { ...x, [campo]: valor } : x)))
      if (falhas === 0) {
        toast({
          title: valor ? 'Tudo ligado' : 'Tudo desligado',
          description: `${gravados.length} ${def.rotulo.toLowerCase()} ${valor ? 'ligado(s)' : 'desligado(s)'}.`,
        })
      } else {
        toast({
          title: 'Gravação parcial',
          description: `${gravados.length} gravado(s), ${falhas} não consegui salvar. Tente de novo.`,
        })
      }
    } catch {
      toast({ title: 'Não consegui salvar', description: 'Nada foi alterado. Tente de novo.' })
    } finally {
      setGravandoLote(false)
    }
  }

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase()
    if (!q) return registros
    return registros.filter((r) =>
      def.campos.some((c) =>
        String(r[c.nome] ?? '')
          .toLowerCase()
          .includes(q),
      ),
    )
  }, [registros, busca, def])

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Configuração</h2>
        <p className="text-sm text-slate-600">
          O que o sistema lê, sobre o que escreve e quando publica. Tudo editável aqui — sem me
          chamar.
        </p>
      </div>

      <div className="flex flex-wrap gap-1 border-b pb-px overflow-x-auto">
        {COLECOES.map((c) => (
          <button
            key={c.chave}
            onClick={() => {
              setAba(c.chave)
              setBusca('')
            }}
            className={`px-3 py-2 text-sm border-b-2 whitespace-nowrap ${
              aba === c.chave
                ? 'border-brand text-primary font-semibold'
                : 'border-transparent text-slate-500 hover:text-primary'
            }`}
          >
            {c.rotulo}
          </button>
        ))}
      </div>

      {
        /* A aba Geração de imagem NÃO tem CRUD genérico: a coleção é de registro
           único e a edição acontece só no EditorGeracaoImagem, logo abaixo. */
        <div className="flex flex-wrap items-start justify-between gap-3" hidden={abaDeEditor}>
          <p className="text-sm text-slate-600 max-w-2xl">{def.descricao}</p>
          <div className="flex gap-2 shrink-0">
            <div className="relative">
              <Search className="h-4 w-4 absolute left-2.5 top-2.5 text-slate-400" />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar…"
                className="h-9 w-44 pl-8"
              />
            </div>
            <Button onClick={abrirNovo} size="sm" className="h-9">
              <Plus className="h-4 w-4 mr-1" />
              Novo
            </Button>
          </div>
        </div>
      }

      {/* HIERARQUIA DE SOBERANIA (pedido do Carlos): aviso curto nas duas abas
          envolvidas — Regras de texto vencem as skills dos tipos de criativo.
          Apenas textual: nenhuma lógica muda. */}
      {aba === 'regras_texto' && (
        <div
          className="flex items-start gap-2 rounded-md border border-brand/40 bg-brand/10 px-3 py-2"
          role="note"
        >
          <ShieldCheck className="h-4 w-4 mt-0.5 shrink-0 text-brand" />
          <p className="text-xs text-primary">
            <span className="font-semibold">Regras soberanas:</span> as regras desta aba são globais
            e valem para todos os tipos de criativo de uma vez — em caso de conflito, elas
            prevalecem sobre a skill do tipo.
          </p>
        </div>
      )}
      {aba === 'tipos_criativo' && (
        <div
          className="flex items-start gap-2 rounded-md border border-slate-300 bg-slate-50 px-3 py-2"
          role="note"
        >
          <ShieldCheck className="h-4 w-4 mt-0.5 shrink-0 text-brand" />
          <p className="text-xs text-primary">
            <span className="font-semibold">Skill e receita orientam o estilo:</span> a skill e a
            receita do tipo (instrução por peça e tetos) definem o estilo/formato e a distribuição
            pelas peças do cadastro, mas não prevalecem sobre as Regras de texto — que são soberanas
            e valem para todos os tipos. Em caso de conflito, a Regra de texto vence.
          </p>
        </div>
      )}

      {def.campoAtivo && !carregando && !erroCarga && (
        <ControleAtivoEmLote
          total={registros.length}
          ligados={registros.filter((r) => !!r[def.campoAtivo as string]).length}
          ocupado={gravandoLote}
          onAplicar={aplicarAtivoEmLote}
        />
      )}

      {carregando && <p className="text-sm text-slate-500">Carregando…</p>}

      {!carregando && erroCarga && !abaDeEditor && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="py-6 space-y-2">
            <p className="text-sm font-medium text-red-900">Não consegui carregar esta lista</p>
            <p className="text-xs text-red-800">
              O servidor respondeu: {erroCarga}. Isto <strong>não</strong> quer dizer que o cadastro
              está vazio — a lista não chegou até aqui.
            </p>
            <Button variant="outline" size="sm" onClick={carregar}>
              Tentar de novo
            </Button>
          </CardContent>
        </Card>
      )}

      {!carregando && !erroCarga && !abaDeEditor && filtrados.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center space-y-2">
            <p className="text-sm text-slate-700 font-medium">
              {busca ? 'Nada encontrado para esta busca.' : 'Nenhum registro ainda.'}
            </p>
            {!busca && (
              <Button variant="outline" size="sm" onClick={abrirNovo}>
                Cadastrar o primeiro
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <div className="space-y-2" hidden={abaDeEditor}>
        {filtrados.map((r) => (
          <Card key={r.id}>
            <CardContent className="p-3 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-sm capitalize">
                    {String(r[def.campoExibicao] ?? '—')}
                  </span>
                  {def.campos
                    .filter((c) => c.tipo === 'select' && r[c.nome])
                    .slice(0, 3)
                    .map((c) => (
                      <Badge
                        key={c.nome}
                        variant="outline"
                        className="font-normal text-[10px] capitalize"
                      >
                        {rotuloOpcao(String(r[c.nome]))}
                      </Badge>
                    ))}
                </div>
                {def.campoExibicaoSec && (
                  <p className="text-xs text-slate-500 truncate mt-0.5">
                    {String(r[def.campoExibicaoSec] ?? '')}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {def.campoAtivo && (
                  <div className="flex items-center gap-1.5 mr-1">
                    <span className="text-[11px] text-slate-500 hidden sm:inline">
                      {r[def.campoAtivo] ? 'ativo' : 'parado'}
                    </span>
                    <Switch
                      checked={!!r[def.campoAtivo]}
                      onCheckedChange={(v) => alternarAtivo(r, v)}
                    />
                  </div>
                )}
                {aba === 'tipos_criativo' && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => setReceitaEmFoco(r)}
                  >
                    Receita
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={() => abrirEdicao(r)} title="Editar">
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => prepararExclusao(r)}
                  title="Apagar"
                  className="text-slate-500 hover:text-red-700"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Editor da RECEITA do tipo (pedido do Carlos, 07/12): instrução por
          peça, limites e proibições como dado editável — salvar aumenta a
          versão, e peça já gerada guarda a versão com que nasceu. */}
      {receitaEmFoco && (
        <div className="pt-4 border-t space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-medium text-sm">
                Receita de “{String(receitaEmFoco.nome || '')}”
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                É o que a IA recebe para montar cada peça deste tipo.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setReceitaEmFoco(null)}>
              Fechar
            </Button>
          </div>
          <EditorReceita
            tipo={receitaEmFoco}
            onSalvo={async () => {
              await carregar()
            }}
          />
        </div>
      )}

      {/* GERAÇÃO DE IMAGEM (pedido do Carlos, 08/12): o que era fixo no código
          — templates de prompt, cores, tipografia, modelo/aspect_ratio/speed —
          editável aqui como dado. A fonte de verdade é a coleção
          config_geracao_imagem, lida pelos 3 caminhos de geração. */}
      {aba === 'geracao_imagem' && <EditorGeracaoImagem />}

      {/* BACKUP (pedido do Carlos, 10/12): onde a cópia do banco fica. Editor
          próprio, como a geração de imagem: a coleção é de registro único e o
          campo aceita o LINK da pasta, com o ID extraído pelo servidor. */}
      {aba === 'backup' && <EditorBackup />}

      {/* A grade de vínculo mora AQUI, dentro do cadastro de rede: ele abre
          "Canais" e vê o que cada rede aceita publicar, sem procurar em outro menu. */}
      {aba === 'canais' && (
        <div className="pt-4 border-t space-y-3">
          <div>
            <h3 className="font-medium text-sm">O que cada rede aceita publicar</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Marque o tipo de criativo que pode ser gerado para cada rede.
            </p>
          </div>
          <GradeRedeTipos />
        </div>
      )}

      {/* Os dois cards abaixo descrevem o SISTEMA de conteúdo; eles não têm
          nada a ver com a aba Backup, que é um editor próprio. Escondidos lá. */}
      {!abaDeEditor && (
        <>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-slate-700">
                O que já funciona
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-slate-600 space-y-1">
              <p>· Coleta de notícia nas fontes ativas, filtrando pelos termos</p>
              <p>· Geração de texto por canal ativo (uma variante por canal)</p>
              <p>
                · Briefing de criativo montado por tipo (carrossel, Reel, estático, artigo),
                editável peça por peça
              </p>
              <p>· Disparo manual e agendado (2ª, 4ª e 6ª às 09h de Brasília)</p>
              <p>· Backup do banco exportado pela rota do sistema, com destino escolhido aqui</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-slate-700">
                O que ainda não está ligado
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-slate-600 space-y-1">
              <p>· Publicação por API no Instagram (depende de permissão da Meta)</p>
              <p>· Publicação por API no LinkedIn</p>
              <p>· Coleta de métrica depois de publicar</p>
            </CardContent>
          </Card>
        </>
      )}

      {/* Formulario */}
      <Dialog open={formAberto} onOpenChange={setFormAberto}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editando ? `Editar ${def.singular}` : `Novo ${def.singular}`}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {def.campos.map((c) => (
              <CampoForm
                key={c.nome}
                campo={c}
                valor={valores[c.nome]}
                erro={erros[c.nome]}
                onChange={(v) => setValores((a) => ({ ...a, [c.nome]: v }))}
              />
            ))}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setFormAberto(false)} disabled={salvando}>
              Cancelar
            </Button>
            <Button onClick={salvar} disabled={salvando}>
              {salvando ? 'Salvando…' : editando ? 'Salvar alteração' : 'Criar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Exclusao */}
      <AlertDialog open={!!apagando} onOpenChange={(o) => !o && setApagando(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Apagar {def.singular} “{apagando ? String(apagando[def.campoExibicao]) : ''}”?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {checandoDep
                ? 'Conferindo se algo depende deste registro…'
                : dependentes.length > 0
                  ? 'Isso está em uso. Apagar quebraria o histórico abaixo.'
                  : 'Nada depende deste registro. A exclusão é definitiva.'}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {dependentes.length > 0 && (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                <span className="font-medium">Bloqueado:</span> {dependentes.join(', ')}. Use{' '}
                <strong>Desativar</strong> em vez de apagar — assim o histórico continua íntegro e o
                registro para de ser usado.
              </AlertDescription>
            </Alert>
          )}

          <Separator />

          <AlertDialogFooter>
            <AlertDialogCancel>Fechar</AlertDialogCancel>
            {dependentes.length === 0 && !checandoDep && (
              <Button variant="destructive" onClick={confirmarExclusao}>
                Apagar definitivo
              </Button>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function CampoForm({
  campo,
  valor,
  erro,
  onChange,
}: {
  campo: CampoDef
  valor: any
  erro?: string
  onChange: (v: any) => void
}) {
  const largura = campo.largura === 'metade' ? 'sm:col-span-1' : 'sm:col-span-2'

  if (campo.tipo === 'bool') {
    return (
      <div className="flex items-center justify-between gap-3 border rounded p-3">
        <div>
          <div className="text-sm font-medium">{campo.rotulo}</div>
          {campo.ajuda && <p className="text-xs text-slate-500">{campo.ajuda}</p>}
        </div>
        <Switch checked={!!valor} onCheckedChange={onChange} />
      </div>
    )
  }

  return (
    <div className={`grid gap-1 ${largura}`}>
      <Label htmlFor={campo.nome} className="text-sm">
        {campo.rotulo}
        {campo.obrigatorio && <span className="text-red-600 ml-0.5">*</span>}
      </Label>

      {campo.tipo === 'select' ? (
        <Select value={String(valor ?? '')} onValueChange={(v) => onChange(v || '')}>
          <SelectTrigger id={campo.nome}>
            <SelectValue placeholder="Escolha" />
          </SelectTrigger>
          <SelectContent>
            {(campo.opcoes || []).map((o) => (
              <SelectItem key={o} value={o}>
                {rotuloOpcao(o)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : campo.tipo === 'textarea' ? (
        <Textarea
          id={campo.nome}
          value={String(valor ?? '')}
          onChange={(e) => onChange(e.target.value)}
          rows={campo.linhas ?? 3}
          className={campo.classeTextarea}
        />
      ) : (
        <Input
          id={campo.nome}
          type={campo.tipo === 'number' ? 'number' : 'text'}
          value={String(valor ?? '')}
          onChange={(e) => onChange(e.target.value)}
          placeholder={campo.tipo === 'url' ? 'https://' : ''}
        />
      )}

      {campo.ajuda && !erro && <p className="text-xs text-slate-500">{campo.ajuda}</p>}
      {erro && <p className="text-xs text-red-600">{erro}</p>}
    </div>
  )
}
