import { useEffect, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { subirArquivoTexto } from '@/lib/drive'
import {
  AlertTriangle,
  CheckCircle2,
  DatabaseBackup,
  FolderOpen,
  Loader2,
  Save,
} from 'lucide-react'

// Aba "Backup" da Configuracao (pedido do Carlos, 10/12).
//
// O que ela e: o lugar onde o DONO diz para onde vai o backup. Antes o destino
// era uma constante no codigo e eu era o unico que sabia qual era.
//
// O que ela NAO e: a tela de restaurar. Restaurar troca o banco inteiro; isso
// nao pode ser um botao de um clique ao lado de "salvar". Backup aqui, restore
// e procedimento.
//
// O campo aceita o LINK da pasta do Drive, porque e isso que a pessoa tem na
// mao. O hook caminho_backup.js extrai o ID e grava ao lado; o que a API usa e
// o ID, o que a pessoa ve e o link.
//
// BOTAO "Fazer um backup agora" (pedido do Carlos): dispara a copia na hora,
// reusando o mecanismo que ja existia — nada novo inventado:
//   1. o dump do banco vem da rota do sistema POST /backend/v1/backup/exportar
//      (pocketbase/hooks/backup_exportar.js), que roda com a SESSAO do usuario;
//   2. a entrega na pasta vai pelo conector do Drive do DONO, no navegador
//      (src/lib/drive.ts), porque o backend nao tem a credencial do Drive.
// Antes disso o dump so existia para prova manual e nada gravava
// ultimo_backup_* — o card "Ultima copia" mostrava sempre "nunca".

type ConfigBackup = {
  id?: string
  nome?: string
  pasta_google_drive?: string
  drive_folder_id?: string
  frequencia?: string
  manter_ultimos?: number
  ativo?: boolean
  ultimo_backup_em?: string
  ultimo_backup_auto_em?: string
  ultimo_backup_registros?: number
  ultimo_backup_arquivo?: string
  observacao?: string
}

const FREQUENCIAS = [
  { valor: 'manual', rotulo: 'Manual (só quando você mandar)' },
  { valor: 'diario', rotulo: 'Todo dia' },
  { valor: 'semanal', rotulo: 'Toda semana' },
  { valor: 'mensal', rotulo: 'Todo mês' },
]

// Aceita o que a pessoa colou e mostra o ID que vai ser usado. Serve para ela
// conferir ANTES de salvar, e nao descobrir depois que colou o link errado.
function extrairId(bruto: string): string {
  const t = String(bruto || '').trim()
  if (t === '') return ''
  if (t.indexOf('http') !== 0 && /^[A-Za-z0-9_-]{20,60}$/.test(t)) return t
  let m = t.match(/\/folders\/([A-Za-z0-9_-]{10,})/)
  if (!m) m = t.match(/[?&]id=([A-Za-z0-9_-]{10,})/)
  return m ? m[1] : ''
}

function quando(iso?: string): string {
  if (!iso) return 'nunca'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return 'nunca'
  return d.toLocaleString('pt-BR')
}

export function EditorBackup() {
  const { toast } = useToast()
  const [reg, setReg] = useState<ConfigBackup | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  const [caminho, setCaminho] = useState('')
  const [frequencia, setFrequencia] = useState('manual')
  const [manter, setManter] = useState('12')
  const [ativo, setAtivo] = useState(true)
  const [copiando, setCopiando] = useState(false)

  useEffect(() => {
    ;(async () => {
      try {
        const lista = await pb.collection('config_backup').getFullList<ConfigBackup>({
          requestKey: null,
        })
        const r = lista[0] || null
        setReg(r)
        if (r) {
          setCaminho(String(r.pasta_google_drive || ''))
          setFrequencia(String(r.frequencia || 'manual'))
          setManter(String(r.manter_ultimos ?? 12))
          setAtivo(!!r.ativo)
        }
      } catch (err: any) {
        setErro(err?.response?.message || err?.message || 'Não consegui carregar.')
      } finally {
        setCarregando(false)
      }
    })()
  }, [])

  const idVisto = extrairId(caminho)
  const caminhoPreenchido = caminho.trim() !== ''
  const caminhoValido = !caminhoPreenchido || idVisto !== ''

  async function salvar() {
    if (!caminhoValido) {
      toast({
        title: 'Esse link não parece uma pasta do Drive',
        description: 'Abra a pasta no Drive, clique em Compartilhar › Copiar link e cole aqui.',
      })
      return
    }
    setSalvando(true)
    try {
      const corpo: Record<string, any> = {
        nome: 'Backup do Radar',
        pasta_google_drive: caminho.trim(),
        frequencia,
        manter_ultimos: Number(manter) || 12,
        ativo,
      }
      if (reg?.id) {
        await pb.collection('config_backup').update(reg.id, corpo)
      } else {
        const novo = await pb.collection('config_backup').create(corpo)
        setReg(novo as ConfigBackup)
      }
      // relê para mostrar o ID que o sistema extraiu e a data do último backup
      const lista = await pb.collection('config_backup').getFullList<ConfigBackup>({
        requestKey: null,
      })
      setReg(lista[0] || null)
      toast({ title: 'Caminho salvo', description: 'O backup vai para essa pasta.' })
    } catch (err: any) {
      toast({
        title: 'Não salvou',
        description: err?.response?.message || err?.message || 'Tente de novo.',
      })
    } finally {
      setSalvando(false)
    }
  }

  /** Roda o backup AGORA: exporta o banco e entrega o JSON na pasta gravada.
   *  Cada passo que falha para tudo com mensagem em portugues — a copia ou
   *  acontece inteira ou nao acontece, metade de um backup e pior que nada.
   */
  async function fazerBackupAgora() {
    const pastaId = reg?.drive_folder_id || extrairId(caminho)
    if (pastaId === '') {
      toast({
        title: 'Não dá para copiar sem destino',
        description:
          'Cole o link da pasta do Drive em "Link da pasta no Drive" e clique em Salvar caminho.',
      })
      return
    }
    setCopiando(true)
    try {
      const r: any = await pb.send('/backend/v1/backup/exportar', { method: 'POST' })
      if (!r || r.ok !== true) {
        throw new Error('O sistema respondeu, mas não devolveu a cópia do banco.')
      }
      const quando = new Date(r.quando || Date.now())
      const p = (n: number) => String(n).padStart(2, '0')
      const nome = `backup-radar_${quando.getFullYear()}-${p(quando.getMonth() + 1)}-${p(
        quando.getDate(),
      )}_${p(quando.getHours())}${p(quando.getMinutes())}.json`
      await subirArquivoTexto({
        folderId: pastaId,
        nome,
        conteudo: JSON.stringify(
          {
            tipo: 'backup-radar',
            quando: r.quando,
            colecoes: r.colecoes,
            total_registros: r.total_registros,
            dados: r.dados,
          },
          null,
          2,
        ),
        mime: 'application/json',
      })
      // Relê o registro para o card "Última cópia" mostrar a cópia que acabou de subir.
      const lista = await pb.collection('config_backup').getFullList<ConfigBackup>({
        requestKey: null,
      })
      setReg(lista[0] || null)
      toast({
        title: 'Backup feito',
        description: `${r.total_registros ?? '—'} registros copiados para a pasta do Drive (${nome}).`,
      })
    } catch (err: any) {
      toast({
        title: 'O backup não foi feito',
        description:
          err?.response?.message ||
          err?.message ||
          'Não consegui copiar. Verifique sua conexão e se o Google Drive está conectado, e tente de novo.',
      })
    } finally {
      setCopiando(false)
    }
  }

  if (carregando) {
    return (
      <Card>
        <CardContent className="py-8 text-sm text-slate-500 flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-medium text-sm">Onde fica o backup</h3>
        <p className="text-xs text-slate-500 mt-1 max-w-2xl">
          A pasta do Google Drive que recebe a cópia do banco. Cole o link da pasta — no Drive, abra
          a pasta e use <strong>Compartilhar › Copiar link</strong>. O sistema extrai o
          identificador sozinho.
        </p>
      </div>

      {erro && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="py-4 text-xs text-red-800">
            O servidor respondeu: {erro}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-slate-700 flex items-center gap-2">
            <FolderOpen className="h-4 w-4" /> Pasta de destino
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label htmlFor="caminho-backup" className="text-xs">
              Link da pasta no Drive
            </Label>
            <Input
              id="caminho-backup"
              value={caminho}
              onChange={(e) => setCaminho(e.target.value)}
              placeholder="https://drive.google.com/drive/folders/..."
              className="mt-1 font-mono text-xs"
            />
            {caminhoPreenchido && !caminhoValido && (
              <p className="text-[11px] text-red-700 mt-1 flex items-center gap-1">
                <AlertTriangle className="h-3 w-3" /> Não encontrei um identificador de pasta nesse
                link.
              </p>
            )}
            {caminhoValido && idVisto !== '' && (
              <p className="text-[11px] text-emerald-700 mt-1 flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" /> Pasta reconhecida: <code>{idVisto}</code>
              </p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label className="text-xs">Com que frequência</Label>
              <Select value={frequencia} onValueChange={setFrequencia}>
                <SelectTrigger className="mt-1 h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FREQUENCIAS.map((f) => (
                    <SelectItem key={f.valor} value={f.valor}>
                      {f.rotulo}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Quantos backups guardar</Label>
              <Input
                value={manter}
                onChange={(e) => setManter(e.target.value.replace(/\D/g, ''))}
                className="mt-1 h-9"
                inputMode="numeric"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              id="backup-ativo"
              type="checkbox"
              checked={ativo}
              onChange={(e) => setAtivo(e.target.checked)}
              className="h-4 w-4"
            />
            <Label htmlFor="backup-ativo" className="text-xs">
              Backup ligado
            </Label>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button size="sm" onClick={salvar} disabled={salvando}>
              {salvando ? (
                <Loader2 className="h-4 w-4 mr-1 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-1" />
              )}
              Salvar caminho
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={fazerBackupAgora}
              disabled={copiando}
              aria-label="Fazer um backup agora"
            >
              {copiando ? (
                <Loader2 className="h-4 w-4 mr-1 animate-spin" />
              ) : (
                <DatabaseBackup className="h-4 w-4 mr-1" />
              )}
              Fazer um backup agora
            </Button>
            {reg?.drive_folder_id && (
              <Badge variant="outline" className="font-normal text-[10px]">
                gravado: {reg.drive_folder_id.substring(0, 10)}…
              </Badge>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-slate-700">Última cópia</CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-slate-600 space-y-1">
          <p>
            Quando: <strong>{quando(reg?.ultimo_backup_em)}</strong>
          </p>
          <p>
            Último backup automático: <strong>{quando(reg?.ultimo_backup_auto_em)}</strong>
          </p>
          <p>
            Registros:{' '}
            <strong>{reg?.ultimo_backup_registros ? reg.ultimo_backup_registros : '—'}</strong>
          </p>
          <p className="break-all">
            Arquivo: <strong>{reg?.ultimo_backup_arquivo || '—'}</strong>
          </p>
          <p className="text-slate-500 pt-2">
            O backup guarda as tabelas de conteúdo. Não guarda usuários nem senhas, e não guarda o
            arquivo das peças já geradas — só o nome de cada uma.
          </p>
        </CardContent>
      </Card>

      {reg?.observacao && (
        <Card>
          <CardContent className="py-3 text-[11px] text-slate-500">{reg.observacao}</CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-slate-700">
            Restaurar é outro caminho
          </CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-slate-600">
          <p>
            Aqui só se escolhe <strong>onde</strong> a cópia fica. Restaurar troca o banco inteiro
            por uma cópia antiga — é procedimento, não botão, porque um clique errado apaga o
            trabalho do dia. Quando precisar, me chame.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

// Variante usada no cadastro genérico: só um campo, reaproveitando o editor.
export default function EditorBackupCampo() {
  return <EditorBackup />
}
