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
  Check,
  CheckCircle2,
  Copy,
  FolderOpen,
  HardDriveDownload,
  Loader2,
  Play,
  RefreshCw,
  Upload,
  Volume2,
  Package,
  Sparkles,
  XCircle,
} from 'lucide-react'
import {
  linkPasta,
  statusDrive,
  entregarCriativo,
  nomeArquivoPeca,
  mimeDeExt,
  type ArquivoCriativo,
} from '@/lib/drive'
import { ConnectPopupBlockedError, connect, disconnect } from '@/lib/skipConnectors'
import { montarZip, baixarBlob, textoParaBytes } from '@/lib/zip'
import { ehArtigo } from '@/lib/criativos'
import { geraImagem, pedeCena, montarInstrucoesHiggsfield } from '@/lib/higgsfield'
import { GradeMidias } from '@/components/gerar/GradeMidias'
import { tokenArquivos, baixarMidia, urlMidia } from '@/lib/midias'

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
    papel?: string
    acao?: string
    acao_nome?: string
    tipo_saida?: string
    provedor?: string
    modelo?: string
    testado?: string
    tem_chave?: boolean
  }>
  faltando?: Array<{ papel?: string; acao?: string; motivo?: string }>
  avisos?: string[]
}

type Plano = {
  ok: boolean
  total: number
  itens: Item[]
  resumo: Array<{ acao?: string; acao_chave?: string; pecas?: number; provedor?: string }>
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
  // O briefing tem lamina de narracao? So entao o botao aparece.
  papeis_narracao: boolean
  // Total de laminas do briefing que geram imagem (DEFAULT DO CARLOS: todas,
  // inclusive as tipograficas — exceto narracao). E o total que o botao
  // "Gerar cenas" mostra antes de gerar.
  total_laminas_imagem: number
  // Quantas dessas ainda NAO tem imagem gravada. E o numero que o botao
  // "Gerar cenas" mostra, e o mesmo que o backend vai gerar. Sem isso
  // o botao oferecia gerar de novo cenas que ja existiam, gastando credito a
  // toa.
  cenas_pendentes: number
  // Midia ja gerada nesta variante (audios/imagens no proprio registro).
  arquivos_gerados: string[]
  // Saida do TIPO, lida do briefing: "texto" e artigo (o produto é o texto);
  // saída de imagem (feed) tem as imagens nascidas no Higgsfield.
  saida: string
  unidade: string
  // O texto aprovado. Só é usado nos tipos com saída "texto": ali o produto
  // final é o texto, e ele precisa ser lido e copiado no próprio card.
  texto: string
  // Id da coleção do registro (pbc_...): o endereço do arquivo protegido
  // precisa dele junto com o id do registro.
  collectionId: string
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
  const [narrando, setNarrando] = useState<string>('')
  // Cenas sendo geradas no Higgsfield (por variante). Estado separado dos
  // demais botões: o botão precisa dizer qual trabalho está rodando.
  const [gerandoCenas, setGerandoCenas] = useState<string>('')
  const [empacotando, setEmpacotando] = useState<string>('')
  // Reconexao do Drive: o consentimento pode ser bloqueado como popup, e aí
  // o link fica disponivel para o usuario abrir com um clique dele.
  const [driveBusy, setDriveBusy] = useState(false)
  const [driveLink, setDriveLink] = useState<string | null>(null)
  const [driveErro, setDriveErro] = useState<string | null>(null)
  // Id da variante cujo texto acabou de ser copiado: vira "Copiado" por 2 s.
  const [copiado, setCopiado] = useState('')

  // filtros
  const [fCanal, setFCanal] = useState('todos')
  const [fTipo, setFTipo] = useState('todos')
  const [fBusca, setFBusca] = useState('')

  async function verificarDrive() {
    try {
      setDrive(await statusDrive())
    } catch {
      setDrive('not_connected')
    }
  }

  useEffect(() => {
    verificarDrive()
  }, [])

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /**
   * Reconecta o Drive pedindo a permissão de ARQUIVO.
   *
   * O botão antigo só aparecia quando o Drive constava como "não conectado".
   * Se a conta já estava conectada com permissão rasa (só identidade), o botão
   * desaparecia e não havia como reautorizar. Agora ele está sempre na tela:
   * conectado, vira "Reconectar".
   */
  async function reconectarDrive() {
    setDriveBusy(true)
    setDriveErro(null)
    setDriveLink(null)
    try {
      if (drive === 'connected') {
        await disconnect('googledrive')
        setDrive('not_connected')
      }
      await connect('googledrive')
      // A janela de consentimento abre em outra aba; a volta dispara o
      // listener de foco que atualiza o estado.
    } catch (e: any) {
      if (e instanceof ConnectPopupBlockedError) setDriveLink(e.url)
      else setDriveErro(String(e?.message || e))
    } finally {
      setDriveBusy(false)
    }
  }

  useEffect(() => {
    const atualizar = () => verificarDrive()
    window.addEventListener('focus', atualizar)
    return () => window.removeEventListener('focus', atualizar)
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
        // EXCECAO ARTIGO: o produto e o texto. Mesmo sem briefing gravado, a
        // linha precisa se comportar como artigo (saida "texto"): copiar o
        // texto, baixar .txt, sem "Montar peças" e sem selo "sem instruções".
        const ehArtigoLinha = ehArtigo({ formato: v.formato, expand: v.expand })
        // Papel de narracao no briefing manda no botao: sem ele, nao aparece.
        const temNarracaoNoBriefing =
          temBriefing &&
          (br.laminas as any[]).some((l: any) => {
            const papel = String(l?.papel || '').toLowerCase()
            const nome = String(l?.nome || '').toLowerCase()
            return papel.indexOf('narracao') === 0 || nome.indexOf('narracao') === 0
          })
        const arquivos = Array.isArray(v.arquivos_gerados) ? v.arquivos_gerados : []
        mapa.set(v.id, {
          id: v.id,
          gancho: v.gancho || '',
          formato: v.formato || '',
          status: v.status,
          tipo_nome: v.expand?.tipo_criativo?.nome || '',
          canal_nome: v.expand?.canal?.nome || '',
          noticia_titulo: v.expand?.noticia?.titulo || '',
          veiculo: v.expand?.noticia?.fonte || '',
          tem_briefing: temBriefing || ehArtigoLinha,
          drive_pasta: v.drive_pasta || '',
          saida: String(br?.saida || (ehArtigoLinha ? 'texto' : '')),
          unidade: String(br?.unidade || 'laminas'),
          texto: v.texto || '',
          aprovado_em: v.aprovado_em || '',
          papeis_narracao: temNarracaoNoBriefing,
          // TOTAL de lâminas que geram imagem. DEFAULT DO CARLOS (09/12):
          // todas — inclusive as tipográficas, exceto narração (ver geraImagem).
          total_laminas_imagem: temBriefing
            ? (br.laminas as any[]).filter((l: any) => geraImagem(l)).length
            : 0,
          // Cenas que o briefing pede e que ainda não têm imagem. Toda lâmina
          // vira imagem (cena ou tipográfica), exceto narração — ver geraImagem.
          cenas_pendentes: (() => {
            if (!temBriefing) return 0
            const pedem = (br.laminas as any[]).filter((l: any) => geraImagem(l)).length
            // Conta só cenas NOMEADAS por lâmina (cena-NN). Contar qualquer
            // imagem subestimava o que falta: em 04/12, 3 imagens nomeadas
            // fizeram o botão anunciar "3 cenas" quando faltavam 4 — a de
            // assinatura nunca seria gerada, porque 7 arquivos existiam mas
            // só 3 tinham nome de cena.
            const jaNomeadas = new Set(
              arquivos
                .map((n) => {
                  const m = /cena[-_](\d{1,2})[-_]/i.exec(n)
                  return m ? Number(m[1]) : 0
                })
                .filter((n) => n > 0),
            )
            return Math.max(0, pedem - jaNomeadas.size)
          })(),
          arquivos_gerados: arquivos,
          collectionId: v.collectionId || '',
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
  }

  function marcarTodasVisiveis(valor: boolean) {
    const novo: Record<string, boolean> = { ...marcadas }
    visiveis.forEach((l) => (novo[l.id] = valor))
    setMarcadas(novo)
  }

  function marcarNoticiaInteira(linha: VarianteLinha) {
    const novo: Record<string, boolean> = { ...marcadas }
    linhas
      .filter((l) => l.noticia_titulo === linha.noticia_titulo)
      .forEach((l) => (novo[l.id] = true))
    setMarcadas(novo)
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
   * Gera a narração de uma variante pelo provedor configurado.
   *
   * É o único pedaço de mídia que o backend executa sozinho: a rota
   * /backend/v1/gerar/narracao chama o provedor, recebe o áudio e guarda na
   * própria variante. Imagem e vídeo ainda não têm adaptador.
   */
  async function narrar(varianteId: string) {
    setNarrando(varianteId)
    try {
      const r: any = await pb.send('/backend/v1/gerar/narracao', {
        method: 'POST',
        body: { variante: varianteId },
      })
      toast({
        title: 'Narração gerada',
        description: `${r.voz || 'voz'} · ${r.caracteres} caracteres · velocidade ${r.speed}`,
      })
      await carregar()
    } catch (err: any) {
      toast({
        title: 'Não gerou a narração',
        description: err?.response?.message || err?.message || 'O provedor de narração recusou.',
      })
    } finally {
      setNarrando('')
    }
  }

  /**
   * GERA AS CENAS do briefing no Higgsfield.
   *
   * Pedido do Carlos (04/12): um botão no /gerar que manda o JSON do briefing
   * para o Higgsfield, no caso de carrossel. As cenas voltam gravadas na
   * própria variante e entram no pacote baixado.
   *
   * Custo: US$ 0,004 por cena (medido 04/12). Um carrossel de 5 lâminas com
   * cena custa ~US$ 0,02. O backend mede antes e recusa se a carteira estiver
   * vazia (402), sem gastar.
   */
  async function gerarCenas(varianteId: string, quantasCenas: number) {
    setGerandoCenas(varianteId)
    try {
      const r: any = await pb.send('/backend/v1/gerar/imagem_briefing', {
        method: 'POST',
        body: { variante: varianteId },
      })

      if (!r?.ok) {
        toast({
          title: 'Não gerou as cenas',
          description: r?.erro || 'O Higgsfield recusou.',
          variant: 'destructive',
        })
        return
      }

      const falhas = Number(r.falhas || 0)
      const usd = r?.estimativa_por_imagem?.usd
      const custo = usd ? ` · ~US$ ${(Number(usd) * r.geradas).toFixed(3)}` : ''

      if (falhas > 0) {
        // O motivo REAL de cada falha, em português, vem do hook
        // (motivos_falha) — não mais um "veja o detalhe" genérico.
        // Antes do "Nada a gerar": com 0/7, este é o caso que importa e a
        // mensagem genérica engolia o motivo que o hook já devolvia.
        const motivos: string[] = Array.isArray(r.motivos_falha) ? r.motivos_falha : []
        toast({
          title: `${r.geradas} de ${r.cenas_pedidas} cenas geradas`,
          description: motivos.slice(0, 3).join(' · ') || 'Falha na geração — tente de novo.',
          variant: 'destructive',
        })
      } else if (r.geradas === 0) {
        toast({
          title: 'Nada a gerar',
          description: r.mensagem || 'Nenhuma lâmina do briefing pede cena.',
        })
      } else {
        toast({
          title: `${r.geradas} cena(s) gerada(s)`,
          description: `Gravadas na variante — entram no pacote baixado e no Higgsfield.${custo}`,
        })
      }

      await carregar()
    } catch (err: any) {
      // "Something went wrong." é a mensagem PADRÃO do SDK do PocketBase para
      // erro de rede sem corpo — acontecia quando o hook passava do prazo da
      // conexão (7 cenas em série levavam 140s). O hook agora responde em
      // tempo; se ainda cair, o aviso orienta sem culpar o usuário.
      const bruta = String(err?.response?.message || err?.message || '')
      const generica = bruta === '' || bruta === 'Something went wrong.'
      toast({
        title: 'Não gerou as cenas',
        description: generica
          ? 'A geração demorou mais do que a conexão aceita e caiu. As cenas podem TER SIDO geradas — recarregue a página e confira as miniaturas antes de tentar de novo (cada tentativa custa crédito).'
          : bruta || 'O servidor recusou a geração de imagem.',
        variant: 'destructive',
      })
      // Se a conexão caiu mas o hook terminou do outro lado, as cenas estão
      // gravadas — recarregar mostra as miniaturas sem gastar crédito de novo.
      if (generica) await carregar()
    } finally {
      setGerandoCenas('')
    }
  }

  /**
   * BAIXA O PACOTE (.zip) do criativo — o caminho que funciona sem conector.
   *
   * O Drive dentro do app está bloqueado pela plataforma ("Connectors are not
   * enabled for this app."). Em vez de travar o trabalho, junta os textos das
   * lâminas, a mídia gerada no backend (áudio), o briefing e o leia-me num
   * arquivo único para o usuário baixar e arrastar no Drive.
   *
   * As IMAGENS não vêm daqui: a lâmina inteira é composta no Higgsfield a
   * partir do instrucoes-higgsfield.json (ordem do Carlos, 04/12). Nada aqui
   * desenha imagem — e nada aqui publica.
   */
  async function baixarPacote(varianteId: string) {
    setEmpacotando(varianteId)
    try {
      const v: any = await pb.collection('variantes').getOne(varianteId, {
        expand: 'noticia,canal,tipo_criativo',
      })
      const briefing = v.briefing || {}
      const laminas: any[] = briefing.laminas || []
      const tipoNome = v.expand?.tipo_criativo?.nome || briefing.tipo || v.formato || 'criativo'
      const canalNome = v.expand?.canal?.nome || 'canal'
      const gancho = v.gancho || ''

      // INSTRUÇÕES PARA O HIGGSFIELD. As lâminas são montadas na ferramenta
      // externa: o pacote tem que levar o JSON de cenas com os prompts de
      // imagem no formato cena + texto entre aspas + tipografia + posição,
      // além do modelo de renderização de texto recomendado.
      // Sem briefing gravado, o pacote AVISA (não sai vazio em silêncio).
      // montarInstrucoesHiggsfield é async (lê a config_geracao_imagem e a
      // exceção do tipo) — sem o await, o pacote saía com uma Promise no
      // lugar do JSON de cenas do Higgsfield.
      const instrucoes = await montarInstrucoesHiggsfield(briefing, {
        tipo: tipoNome,
        canal: canalNome,
        gancho,
        veiculo: v.expand?.noticia?.fonte || '',
        tituloNoticia: v.expand?.noticia?.titulo || '',
        // A exceção de imagem (modelo/proporção/velocidade) é por TIPO de
        // criativo — o id vem do expand da variante.
        tipoId: v.expand?.tipo_criativo?.id || '',
      })

      const arquivos: Array<{ nome: string; dados: Uint8Array }> = []

      // ---------------------------------------------------------------------
      // ARTIGO É UM TEXTO SÓ. O pacote leva UM arquivo (decisão do Carlos,
      // 01/12: "Não deveria ter baixado somente o texto (1 arquivo)?").
      //
      // Antes caía no pacote genérico de peças, que para um artigo de 383
      // palavras baixava 9 arquivos: um .txt por "lâmina", briefing.json e
      // leia-me — todos vazios, porque artigo não tem lâmina nenhuma. O
      // produto do artigo é o texto, e é isso que ele cola no LinkedIn.
      // ---------------------------------------------------------------------
      if (String(briefing?.saida || v.saida || '') === 'texto') {
        const d = new Date()
        const p2 = (n: number) => String(n).padStart(2, '0')
        const dia = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
        const limpa = (t: string) =>
          String(t || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 40)

        const corpo = String(v.texto || '').trim()
        const texto = [corpo, '', String(v.hashtags || '').trim()]
          .join('\n')
          .replace(/\n{3,}/g, '\n\n')
          .trim()

        if (texto === '') {
          toast({
            title: 'Nada para empacotar',
            description: 'Este artigo está sem texto.',
          })
          return
        }

        const nome = `${dia}_${limpa(tipoNome)}_${limpa(canalNome)}_${limpa(gancho)}.txt`
        baixarBlob(new Blob([texto], { type: 'text/plain;charset=utf-8' }), nome)
        toast({
          title: 'Texto baixado',
          description: `1 arquivo: ${nome}`,
        })
        return
      }

      // 1. Mídia gerada pelo backend (cenas do Higgsfield, áudio da narração).
      //
      // Por que o token: a migração 0069 tornou arquivos_gerados PROTEGIDO —
      // /api/files/... devolve 404 sem token de arquivo, mesmo logado. Era
      // isso que enchia o zip de FALHOU-*.txt: a mídia EXISTIA, o fetch é que
      // levava 404. O token vem da sessão (pb.files.getToken) e vale poucos
      // minutos, então pego na hora do pacote.
      const gerados: string[] = Array.isArray(v.arquivos_gerados) ? v.arquivos_gerados : []
      let falhaMidia = ''
      if (gerados.length > 0) {
        let token = ''
        try {
          token = await tokenArquivos()
        } catch (_) {
          // Sem sessão não há token; as URLs seguem sem ele e falham, mas o
          // aviso do leia-me explica o que aconteceu.
        }
        for (const nome of gerados) {
          try {
            arquivos.push({ nome, dados: await baixarMidia(v, nome, token) })
          } catch (err: any) {
            // Só avisa depois: uma cena que não desceu não pode matar o pacote.
            falhaMidia = falhaMidia ? `${falhaMidia}, ${nome}` : nome
            arquivos.push({
              nome: `FALHOU-${nome}.txt`,
              dados: textoParaBytes(
                `Este arquivo não pôde ser baixado do Radar (${err?.message || 'erro'}).`,
              ),
            })
          }
        }
      }

      // 3. Textos por lâmina, briefing e leia-me — o pacote é conferível
      laminas.forEach((l: any, i: number) => {
        const n = String(i + 1).padStart(2, '0')
        const partes = [`PEÇA ${n} — ${l.papel || ''}`, '', String(l.texto || '')]
        if (l.fala) partes.push('', 'FALA', String(l.fala))
        if (l.duracao) partes.push('', `DURAÇÃO: ${l.duracao}s`)
        if (l.instrucao) partes.push('', 'INSTRUÇÃO', String(l.instrucao))
        arquivos.push({ nome: `peca-${n}.txt`, dados: textoParaBytes(partes.join('\n')) })
      })

      if (instrucoes) {
        arquivos.push({
          nome: 'instrucoes-higgsfield.json',
          dados: textoParaBytes(JSON.stringify(instrucoes, null, 2)),
        })
      } else {
        arquivos.push({
          nome: 'ATENCAO-sem-instrucoes-higgsfield.txt',
          dados: textoParaBytes(
            [
              'Este card ainda NÃO tem instruções de criativo geradas.',
              '',
              'O pacote sai sem o JSON do Higgsfield (instrucoes-higgsfield.json).',
              'Gere as instruções de IA no card de aprovação e baixe o pacote de novo.',
            ].join('\n'),
          ),
        })
      }

      arquivos.push({
        nome: 'briefing.json',
        dados: textoParaBytes(JSON.stringify(briefing, null, 2)),
      })

      const leiaMe = [
        'CRIATIVO GERADO PELO RADAR',
        '',
        `Tipo: ${tipoNome}`,
        `Canal: ${canalNome}`,
        `Gancho: ${gancho}`,
        `Gerado em: ${new Date().toLocaleString('pt-BR')}`,
        '',
        `Mídia gerada no backend: ${gerados.length}`,
        falhaMidia ? `Mídia que falhou no download: ${falhaMidia}` : '',
        'COMO USAR',
        '1. instrucoes-higgsfield.json é o que monta as lâminas: envia cada prompt de imagem ao Higgsfield.',
        '2. O texto exato de cada lâmina já vai entre aspas no prompt, com tipografia e posição.',
        '3. O .mp3 é a narração, quando o tipo pede voz.',
        '4. briefing.json e os peca-*.txt são o registro do que foi aprovado.',
        instrucoes
          ? '5. Envie os prompts ao Higgsfield no modelo indicado em modelo_renderizacao_texto de cada lâmina.'
          : '5. ATENCAO: SEM instruções-higgsfield.json — este card ainda não tem instruções geradas.',
        '',
        'Nada aqui foi publicado. A publicação é outra etapa.',
      ].join('\n')
      arquivos.push({ nome: 'leia-me.txt', dados: textoParaBytes(leiaMe) })

      if (arquivos.length === 0) {
        toast({
          title: 'Nada para empacotar',
          description: 'Monte as peças ou gere a narração antes de baixar.',
        })
        return
      }

      // Nome do arquivo: dia_tipo_canal_gancho
      const d = new Date()
      const p2 = (n: number) => String(n).padStart(2, '0')
      const dia = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
      const limpa = (t: string) =>
        String(t || '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 40)

      const nome = `${dia}_${limpa(tipoNome)}_${limpa(canalNome)}_${limpa(gancho)}.zip`
      const zip = montarZip(arquivos)
      baixarBlob(zip, nome)

      toast({
        title: instrucoes ? 'Pacote baixado' : 'Pacote baixado, SEM instruções do Higgsfield',
        description: instrucoes
          ? `${arquivos.length} arquivo(s) em ${nome}, com o JSON de instruções das cenas. Arraste para o Drive.`
          : `${arquivos.length} arquivo(s) em ${nome}. Este card ainda não tem instruções de criativo geradas — o JSON do Higgsfield não veio. Gere as instruções de IA no card de aprovação e baixe de novo.`,
        variant: instrucoes ? undefined : 'destructive',
      })
    } catch (err: any) {
      toast({
        title: 'Não consegui montar o pacote',
        description: err?.message || String(err),
      })
    } finally {
      setEmpacotando('')
    }
  }

  /** Uma variante tem papel de narração no briefing? */
  function temNarracao(l: VarianteLinha): boolean {
    return l.papeis_narracao === true
  }

  /** Contagem de palavras, para o artigo mostrar o tamanho do texto. */
  function contarPalavras(t?: string): number {
    return String(t || '')
      .split(/\s+/)
      .filter((p) => p.length > 0).length
  }

  /**
   * Copia o texto do artigo.
   *
   * O artigo não tem peça: o produto final é o texto, e o destino é o
   * LinkedIn. Copiar é a ação que ele realmente faz depois de aprovar.
   */
  async function copiarTexto(l: VarianteLinha) {
    try {
      await navigator.clipboard.writeText(l.texto || '')
      setCopiado(l.id)
      setTimeout(() => setCopiado(''), 2000)
      toast({
        title: 'Texto copiado',
        description: `${contarPalavras(l.texto)} palavras na área de transferência.`,
      })
    } catch {
      toast({
        title: 'O navegador bloqueou a cópia',
        description: 'Abra o texto no card e selecione manualmente.',
      })
    }
  }

  /**
   * Entrega o criativo no Drive.
   *
   * Grava o que já existe de forma definitiva: o texto de cada peça, o
   * briefing, a ficha e o manifest. A mídia que o backend gerou (áudio da
   * narração, cenas do Higgsfield) entra como binário.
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

      // Monta as peças de texto a partir do briefing.
      const pecasTexto: ArquivoCriativo[] = laminas.map((l: any, i: number) => {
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
        pecas: pecasTexto,
        // Binários que sobem junto: a mídia que o backend gerou (cenas do
        // Higgsfield, áudio da narração), baixada pela URL. collectionId vem
        // do REGISTRO (pbc_...).
        //
        // Mesmo defeito do pacote: o campo é PROTEGIDO (migração 0069), então
        // a URL sem token devolve 404 e a mídia não chegava ao Drive. O token
        // de arquivo da sessão vai anexado, como no pacote.
        midia: await Promise.all(
          (Array.isArray(v.arquivos_gerados) ? v.arquivos_gerados : []).map(
            async (nome: string) => {
              let token = ''
              try {
                token = await tokenArquivos()
              } catch (_) {
                // segue sem token: a entrega mostra a falha no manifest
              }
              return {
                nome,
                mime: mimeDeExt(String(nome).split('.').pop() || ''),
                url: urlMidia({ id: v.id, collectionId: v.collectionId }, nome, token),
              }
            },
          ),
        ),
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

      // Mídia que não subiu não pode sumir em silêncio.
      const falhou = entrega.manifest?.midia_falhou || []
      toast({
        title: falhou.length > 0 ? 'Gravado, com pendência' : 'Gravado no Drive',
        description:
          falhou.length > 0
            ? `${entrega.arquivos.length} arquivo(s) em ${entrega.caminho}. Falhou: ${falhou
                .map((f: any) => f.nome)
                .join(', ')}`
            : `${entrega.arquivos.length} arquivo(s) em ${entrega.caminho}`,
        variant: falhou.length > 0 ? 'destructive' : undefined,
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
    <div className="container mx-auto max-w-6xl space-y-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Gerar</h1>
          <p className="text-sm text-muted-foreground">
            Variante aprovada entra aqui. O plano diz o que sai, por qual motor; a geração produz a
            peça; a entrega grava no Drive. Nada é publicado.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={carregar} disabled={carregando}>
            {carregando ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Atualizar
          </Button>
          {/* Sempre visível: conectado vira "Reconectar", porque a conta pode
              estar ligada com permissão rasa e precisar de reautorização. */}
          <Button size="sm" onClick={reconectarDrive} disabled={driveBusy}>
            {driveBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <HardDriveDownload className="h-4 w-4" />
            )}
            {drive === 'connected' ? 'Reconectar Drive' : 'Conectar Drive'}
          </Button>
        </div>
      </div>

      {drive === 'connected' && (
        <Alert>
          <CheckCircle2 className="h-4 w-4" />
          <AlertTitle>Drive conectado</AlertTitle>
          <AlertDescription className="text-sm">
            Se a gravação falhar, use <strong>Baixar pacote</strong>: o .zip traz as peças, a
            narração e o briefing prontos para arrastar no Drive.
          </AlertDescription>
        </Alert>
      )}

      {driveLink && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>O navegador bloqueou a janela de autorização</AlertTitle>
          <AlertDescription className="text-sm">
            Abra a página de conexão:{' '}
            <a href={driveLink} target="_blank" rel="noopener noreferrer" className="underline">
              autorizar o Google Drive
            </a>
          </AlertDescription>
        </Alert>
      )}

      {driveErro && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Não consegui abrir a autorização</AlertTitle>
          <AlertDescription className="text-sm">{driveErro}</AlertDescription>
        </Alert>
      )}

      {erroCarga && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Não carregou</AlertTitle>
          <AlertDescription>{erroCarga}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Variantes aprovadas</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-44">
              <Label className="text-xs">Canal</Label>
              <Select value={fCanal} onValueChange={setFCanal}>
                <SelectTrigger className="h-9">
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
            <div className="w-44">
              <Label className="text-xs">Tipo</Label>
              <Select value={fTipo} onValueChange={setFTipo}>
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  {tipos.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-48 flex-1">
              <Label className="text-xs">Buscar</Label>
              <Input
                className="h-9"
                value={fBusca}
                onChange={(e) => setFBusca(e.target.value)}
                placeholder="gancho, notícia ou veículo"
              />
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => marcarTodasVisiveis(true)}>
                Marcar todas
              </Button>
              <Button variant="ghost" size="sm" onClick={() => marcarTodasVisiveis(false)}>
                Limpar
              </Button>
            </div>
          </div>

          <Separator />

          {carregando && (
            <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
            </div>
          )}

          {!carregando && visiveis.length === 0 && (
            <div className="py-6 text-sm text-muted-foreground">
              Nenhuma variante aprovada com esse filtro. Aprove uma variante para ela aparecer aqui.
            </div>
          )}

          <div className="space-y-2">
            {visiveis.map((l) => {
              const item = itemPorVariante[l.id]
              return (
                <div
                  key={l.id}
                  className="flex flex-wrap items-start gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/40"
                >
                  <Checkbox
                    className="mt-1"
                    checked={!!marcadas[l.id]}
                    onCheckedChange={(c) => marcar(l.id, !!c)}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary" className="text-xs">
                        {l.tipo_nome || FORMATO_LABEL[l.formato] || l.formato}
                      </Badge>
                      <span className="text-xs text-muted-foreground">{l.canal_nome}</span>
                      {l.arquivos_gerados.length > 0 && (
                        <Badge variant="outline" className="text-xs">
                          {l.arquivos_gerados.length} mídia gerada
                        </Badge>
                      )}
                      {!l.tem_briefing && l.saida !== 'texto' && (
                        <Badge variant="destructive" className="text-xs">
                          sem instruções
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

                    {/* MINIATURAS das mídias geradas (pedido do Carlos): a
                        contagem virou rosto. Cada uma abre no lightbox e tem
                        download individual. O artigo (saída texto) não tem
                        mídia, e a grade some sozinha quando não há arquivos. */}
                    {l.arquivos_gerados.length > 0 && (
                      <GradeMidias
                        varianteId={l.id}
                        collectionId={l.collectionId}
                        nomes={l.arquivos_gerados}
                      />
                    )}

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

                    {/* ARTIGO: o produto final é o TEXTO. Antes o card não dava
acesso ao texto aprovado em lugar nenhum desta tela.
Agora o card traz o texto, para ler e copiar. */}
                    {l.saida === 'texto' && (
                      <details className="mt-2 rounded-md border bg-secondary/40 p-2">
                        <summary className="cursor-pointer text-xs font-medium text-foreground select-none">
                          Ver o texto do artigo ({contarPalavras(l.texto)} palavras)
                        </summary>
                        <p className="mt-2 whitespace-pre-line text-xs text-foreground/90 leading-relaxed">
                          {l.texto || '(sem texto)'}
                        </p>
                      </details>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    {/* ARTIGO: "Montar peças" não existe — a peça é o texto.
                        No lugar entra "Copiar texto", que é a ação real dele:
                        levar o texto para o LinkedIn. */}
                    {l.saida === 'texto' ? (
                      <Button
                        variant="default"
                        size="sm"
                        onClick={() => copiarTexto(l)}
                        title="Copiar o texto do artigo para colar no LinkedIn"
                      >
                        {copiado === l.id ? (
                          <Check className="h-4 w-4" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                        {copiado === l.id ? 'Copiado' : 'Copiar texto'}
                      </Button>
                    ) : null}
                    {/* GERAR CENAS (Higgsfield) — pedido do Carlos em 04/12.
                        Só aparece em tipo COM imagem: carrossel, reels, outdoor,
                        estático e filme. Artigo é texto e não tem cena.
                        O botão diz quantas cenas e quanto custa ANTES de gastar:
                        US$ 0,004 por cena, medido em 04/12. */}
                    {l.saida !== 'texto' && l.total_laminas_imagem > 0 && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => gerarCenas(l.id, l.cenas_pendentes)}
                        disabled={gerandoCenas === l.id || !l.tem_briefing}
                        title={
                          `Manda o briefing para o Higgsfield e gera ${l.cenas_pendentes} de ` +
                          `${l.total_laminas_imagem} cena(s) ` +
                          `(~US$ ${(0.004 * l.cenas_pendentes).toFixed(3)}). ` +
                          'Todas as lâminas geram imagem (default), a tipográfica inclusive. ' +
                          'As imagens voltam gravadas nesta variante.'
                        }
                      >
                        {gerandoCenas === l.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Sparkles className="h-4 w-4" />
                        )}
                        {gerandoCenas === l.id
                          ? `Gerando ${l.cenas_pendentes}…`
                          : `Gerar ${l.cenas_pendentes} de ${l.total_laminas_imagem} cena(s)`}
                      </Button>
                    )}
                    {l.saida !== 'texto' && (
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
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        if (l.saida !== 'texto' && !l.tem_briefing) {
                          toast({
                            title: 'Sem instruções',
                            description:
                              'Este card ainda não tem instruções de criativo geradas — o pacote sairia sem o JSON do Higgsfield. Gere as instruções de IA no card de aprovação e baixe de novo.',
                            variant: 'destructive',
                          })
                        }
                        baixarPacote(l.id)
                      }}
                      disabled={
                        empacotando === l.id ||
                        (l.saida === 'texto'
                          ? !l.texto
                          : !l.tem_briefing && l.arquivos_gerados.length === 0)
                      }
                      title={
                        l.saida === 'texto'
                          ? 'Baixa o texto do artigo em um arquivo .txt, pronto para colar no LinkedIn'
                          : l.tem_briefing
                            ? 'Baixa um .zip com as peças, a narração, o briefing e o JSON de instruções para o Higgsfield'
                            : 'Sem instruções geradas — o pacote sai sem o JSON do Higgsfield'
                      }
                    >
                      {empacotando === l.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Package className="h-4 w-4" />
                      )}
                      {l.saida === 'texto' ? 'Baixar texto' : 'Baixar pacote'}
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
                  Gerar
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ------------------------------------------------ diálogo do plano */}
      <Dialog open={!!plano} onOpenChange={(o) => !o && setPlano(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Plano de mídia</DialogTitle>
            <DialogDescription>
              O que vai ser gerado, por qual motor, e o que está faltando. Nada é gerado antes de
              você confirmar.
            </DialogDescription>
          </DialogHeader>

          {plano && (
            <div className="max-h-[60vh] space-y-3 overflow-y-auto">
              <div className="flex gap-4 text-sm">
                <span>
                  <strong>{plano.total}</strong> item(ns)
                </span>
                <span className="text-emerald-700">
                  <strong>{plano.prontos}</strong> pronto(s)
                </span>
                <span className="text-destructive">
                  <strong>{plano.bloqueados}</strong> bloqueado(s)
                </span>
              </div>

              {(plano.resumo || []).length > 0 && (
                <div className="rounded border p-3 text-sm">
                  <div className="mb-1 font-medium">Resumo do lote</div>
                  {plano.resumo.map((r, i) => (
                    <div key={i} className="text-muted-foreground">
                      {r.pecas}× {r.acao || r.acao_chave} → {r.provedor || 'sem provedor'}
                    </div>
                  ))}
                </div>
              )}

              {(plano.itens || []).map((i) => (
                <div key={i.variante} className="rounded border p-3 text-sm">
                  <div className="font-medium">{i.gancho || '(sem gancho)'}</div>
                  <div className="text-xs text-muted-foreground">
                    {i.tipo} · {i.saida}
                  </div>
                  {i.estado === 'pronto_para_gerar' ? (
                    <div className="mt-1 space-y-1">
                      {(i.pedidos || []).map((p, k) => (
                        <div key={k} className="text-xs">
                          <Badge variant="outline" className="mr-1">
                            {p.papel}
                          </Badge>
                          {p.acao_nome} → {p.provedor}
                          {p.tem_chave === false && (
                            <span className="ml-1 text-amber-700">(sem chave)</span>
                          )}
                          {p.testado !== 'ok' && (
                            <span className="ml-1 text-amber-700">(não testado)</span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-1 text-xs text-destructive">{i.erro}</div>
                  )}
                  {(i.faltando || []).length > 0 && (
                    <div className="mt-1 text-xs text-destructive">
                      {(i.faltando || []).map((f, k) => (
                        <div key={k}>
                          {f.papel}: {f.motivo}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {resultado && (
                <Alert>
                  <CheckCircle2 className="h-4 w-4" />
                  <AlertTitle>{resultado.ok ? 'Lote criado' : 'Nada gerado'}</AlertTitle>
                  <AlertDescription>{resultado.mensagem}</AlertDescription>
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
              Gerar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {selecionadas.length === 0 && (
        <div className="text-xs text-muted-foreground">
          Nada foi publicado. Use <strong>Entregar</strong> para gravar no Drive ou{' '}
          <strong>Baixar pacote</strong> para levar o .zip na mão. A publicação é outra etapa.
        </div>
      )}
    </div>
  )
}
