import { useEffect, useMemo, useState } from 'react'
import pb, { type Variante } from '@/lib/pocketbase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { useToast } from '@/hooks/use-toast'
import { Info, Loader2, Trophy } from 'lucide-react'

type Avaliada = {
  variante: string
  gancho: string
  noticia: string
  termo: string
  repete_assunto: boolean
  nota: number
  pontos: { gancho: number; frescor: number; risco: number; formato: number; cta: number }
  motivos: string[]
}

type Resultado = {
  ok: boolean
  simulado?: boolean
  escolhida: Avaliada | null
  motivo?: string
  total_avaliadas?: number
  repetindo_assunto?: boolean
  avaliadas: Avaliada[]
}

// Projecao do que o sistema publicaria se o automatico estivesse ligado hoje.
// Nota explicavel: cada candidato mostra pontos e motivos, para o Carlos
// auditar a escolha em vez de confiar nela.
export default function Escolha() {
  const { toast } = useToast()
  const [dados, setDados] = useState<Resultado | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [canais, setCanais] = useState<any[]>([])
  const [canal, setCanal] = useState('')
  // O formato NAO e escolha livre: o Instagram publica carrossel e o LinkedIn
  // publica artigo. Deixar o usuario trocar aqui criava candidato para um
  // formato que aquele canal nunca vai usar. O formato segue a rede.
  const redeDoCanal = (id: string) =>
    String((canais.find((c: any) => c.id === id) || {}).tipo_rede || 'instagram')
  const formatoDoCanal = redeDoCanal(canal) === 'linkedin' ? 'artigo' : 'carrossel'
  const [semCanal, setSemCanal] = useState(false)

  useEffect(() => {
    ;(async () => {
      try {
        // Se nenhum canal estiver ativo, mostra todos: uma tela em branco
        // dizendo so "Calculando..." nao explica nada. Foi o que aconteceu
        // quando o unico canal ativo estava desligado.
        let cs: any[] = await pb.collection('canais').getFullList({ filter: 'ativo = true' })
        if (cs.length === 0) {
          cs = await pb.collection('canais').getFullList()
          setSemCanal(true)
        }
        setCanais(cs)
        if (cs.length > 0) setCanal(cs[0].id)
        else setCarregando(false)
      } catch (err: any) {
        setErro(err?.message || 'Nao consegui carregar os canais.')
        setCarregando(false)
      }
    })()
  }, [])

  useEffect(() => {
    if (!canal) {
      setCarregando(false)
      return
    }
    calcular()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canal])

  async function calcular() {
    setCarregando(true)
    setErro('')
    try {
      const r: any = await pb.send('/backend/v1/selecao/escolher', {
        method: 'POST',
        body: { canal, formato: formatoDoCanal, simular: true },
      })
      if (r && r.ok) setDados(r)
      else setErro(r?.motivo || 'Não consegui calcular.')
    } catch (err: any) {
      setErro(err?.response?.message || err?.message || 'Falha ao calcular as notas.')
    } finally {
      setCarregando(false)
    }
  }

  const ordenadas = useMemo(() => dados?.avaliadas || [], [dados])

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Escolha do dia</h2>
        <p className="text-sm text-slate-600">
          Se a aprovação fosse automática hoje, este é o post que sairia — e por quê. Nada é
          publicado nem aprovado aqui: é só o cálculo.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={canal}
          onChange={(e) => setCanal(e.target.value)}
          className="text-sm border rounded px-2 py-1.5 bg-white"
        >
          {canais.map((c: any) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
        <span className="text-xs text-slate-600 border rounded px-2 py-1.5 bg-slate-50">
          Formato deste canal:{' '}
          <strong>{formatoDoCanal === 'artigo' ? 'Artigo' : 'Carrossel'}</strong>
        </span>
        <Button variant="outline" size="sm" onClick={calcular} disabled={carregando}>
          {carregando ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Recalcular'}
        </Button>
      </div>

      {semCanal && (
        <Alert className="border-amber-300 bg-amber-50">
          <Info className="h-4 w-4" />
          <AlertTitle>Nenhum canal ativo</AlertTitle>
          <AlertDescription className="text-xs">
            Todos os canais estão desligados na Configuração. Mostrando todos para você escolher,
            mas sem canal ativo o sistema não gera post.
          </AlertDescription>
        </Alert>
      )}

      {carregando && <p className="text-sm text-slate-500">Calculando…</p>}

      {erro && (
        <Alert className="border-red-200 bg-red-50">
          <Info className="h-4 w-4" />
          <AlertTitle>Não consegui calcular</AlertTitle>
          <AlertDescription className="text-xs">{erro}</AlertDescription>
        </Alert>
      )}

      {!carregando && dados && dados.avaliadas.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center text-sm text-slate-600">
            Nenhum candidato para este canal e formato. Rode um disparo para gerar.
          </CardContent>
        </Card>
      )}

      {!carregando && dados && dados.escolhida && (
        <>
          {dados.repetindo_assunto && (
            <Alert className="border-amber-300 bg-amber-50">
              <Info className="h-4 w-4" />
              <AlertTitle>Todos repetem assunto recente</AlertTitle>
              <AlertDescription className="text-xs">
                Escolhi o de maior nota, mas nenhum é de assunto novo. O perfil tende a ficar
                repetitivo — vale cadastrar mais termos.
              </AlertDescription>
            </Alert>
          )}

          <Card className="border-emerald-300 bg-emerald-50/40">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2 text-emerald-900">
                <Trophy className="h-4 w-4" />
                Saíria este — nota {dados.escolhida.nota} de 78
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm font-medium text-slate-900">{dados.escolhida.gancho}</p>
              <p className="text-xs text-slate-600">{dados.escolhida.noticia}</p>
              <div className="grid grid-cols-5 gap-2 text-center">
                {[
                  ['Gancho', dados.escolhida.pontos.gancho, 30],
                  ['Atualidade', dados.escolhida.pontos.frescor, 20],
                  ['Números', dados.escolhida.pontos.risco, 4],
                  ['Formato', dados.escolhida.pontos.formato, 10],
                  ['CTA', dados.escolhida.pontos.cta, 8],
                ].map(([rot, val, max]: any) => (
                  <div key={rot} className="rounded border bg-white py-1.5">
                    <div className="text-[9px] uppercase tracking-wide text-slate-400">{rot}</div>
                    <div className="text-sm font-semibold">
                      {val}
                      <span className="text-[10px] text-slate-400">/{max}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="space-y-1">
                <div className="text-[9px] uppercase tracking-wide text-slate-400">Por quê</div>
                {dados.escolhida.motivos.map((m, i) => (
                  <p
                    key={i}
                    className={`text-[11px] leading-snug ${
                      m.indexOf('PENALIDADE') >= 0 ? 'text-red-800' : 'text-slate-600'
                    }`}
                  >
                    · {m}
                  </p>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-slate-700">
                Todos os avaliados ({ordenadas.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5">
              {ordenadas.map((a) => (
                <div
                  key={a.variante}
                  className="flex items-start gap-2 text-xs py-1 border-b last:border-0"
                >
                  <span
                    className={`shrink-0 font-mono text-[11px] px-1.5 rounded ${
                      a.nota >= 55
                        ? 'bg-emerald-100 text-emerald-800'
                        : a.nota >= 40
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {a.nota}
                  </span>
                  <span className="flex-1 text-slate-700 leading-snug">{a.gancho}</span>
                  {a.repete_assunto && (
                    <Badge variant="outline" className="text-[9px] shrink-0">
                      assunto repetido
                    </Badge>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>

          <p className="text-[11px] text-slate-500">
            {dados.motivo} · {dados.total_avaliadas} candidato(s) avaliado(s).
          </p>
        </>
      )}
    </div>
  )
}
