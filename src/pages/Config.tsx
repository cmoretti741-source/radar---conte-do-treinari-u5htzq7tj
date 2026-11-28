import { useEffect, useState } from 'react'
import pb, { type Canal } from '@/lib/pocketbase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/hooks/use-toast'

type Fonte = { id: string; nome: string; url: string; tipo: string; escopo: string; ativo: boolean }
type Termo = { id: string; nome: string; ativo: boolean; prioridade: number }
type Calendario = {
  id: string
  dia_semana: string
  formato: string
  pilar: string
  horario: string
  ativo: boolean
}

const DIA: Record<string, string> = {
  segunda: 'Segunda',
  terca: 'Terça',
  quarta: 'Quarta',
  quinta: 'Quinta',
  sexta: 'Sexta',
  sabado: 'Sábado',
  domingo: 'Domingo',
}

export default function Config() {
  const { toast } = useToast()
  const [fontes, setFontes] = useState<Fonte[]>([])
  const [termos, setTermos] = useState<Termo[]>([])
  const [canais, setCanais] = useState<Canal[]>([])
  const [cal, setCal] = useState<Calendario[]>([])
  const [carregando, setCarregando] = useState(true)

  async function carregar() {
    setCarregando(true)
    try {
      const [f, t, c, k] = await Promise.all([
        pb.collection('fontes').getFullList<Fonte>({ sort: 'nome' }),
        pb.collection('termos').getFullList<Termo>({ sort: 'prioridade' }),
        pb.collection('canais').getFullList<Canal>({ sort: 'nome' }),
        pb.collection('calendario_publicacao').getFullList<Calendario>({ sort: 'horario' }),
      ])
      setFontes(f)
      setTermos(t)
      setCanais(c)
      setCal(k)
    } catch {
      toast({ title: 'Não consegui carregar a configuração' })
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function alternar(colecao: string, id: string, ativo: boolean) {
    try {
      await pb.collection(colecao).update(id, { ativo })
      await carregar()
    } catch {
      toast({ title: 'Não consegui salvar', description: 'Tente de novo.' })
    }
  }

  if (carregando) return <p className="text-sm text-slate-500">Carregando…</p>

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Configuração</h2>
        <p className="text-sm text-slate-600">
          O que o sistema lê, sobre o que ele escreve e quando publica. Tudo aqui é dado editável:
          mexer não exige mexer em código.
        </p>
      </div>

      <Tabs defaultValue="fontes">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="fontes">Fontes ({fontes.length})</TabsTrigger>
          <TabsTrigger value="termos">Termos ({termos.length})</TabsTrigger>
          <TabsTrigger value="canais">Canais ({canais.length})</TabsTrigger>
          <TabsTrigger value="calendario">Calendário ({cal.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="fontes" className="space-y-3">
          <p className="text-xs text-slate-500">
            Todas foram testadas: abriram e trouxeram notícia do dia. Desligar uma fonte tira ela da
            coleta sem apagar nada.
          </p>
          {fontes.map((f) => (
            <Card key={f.id}>
              <CardContent className="p-4 flex items-start justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-sm">{f.nome}</span>
                    <Badge variant="outline" className="font-normal uppercase text-[10px]">
                      {f.tipo}
                    </Badge>
                    <Badge variant="outline" className="font-normal text-[10px]">
                      {f.escopo}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500 truncate" title={f.url}>
                    {f.url}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-slate-500">{f.ativo ? 'ativa' : 'parada'}</span>
                  <Switch checked={f.ativo} onCheckedChange={(v) => alternar('fontes', f.id, v)} />
                </div>
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="termos" className="space-y-3">
          <p className="text-xs text-slate-500">
            Assunto que a coleta persegue. Termo amplo traz blog perene; termo estreito traz
            notícia.
          </p>
          {termos.map((t) => (
            <Card key={t.id}>
              <CardContent className="p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400 w-4">{t.prioridade}</span>
                  <span className="text-sm font-medium capitalize">{t.nome}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-slate-500">{t.ativo ? 'ativo' : 'parado'}</span>
                  <Switch checked={t.ativo} onCheckedChange={(v) => alternar('termos', t.id, v)} />
                </div>
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="canais" className="space-y-3">
          <p className="text-xs text-slate-500">
            Onde o conteúdo sai. Publicação por API ainda não está ligada em nenhum canal — hoje o
            sistema para no rascunho aprovado.
          </p>
          {canais.map((c) => (
            <Card key={c.id}>
              <CardContent className="p-4 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium">{c.nome}</span>
                    <Badge variant="outline" className="font-normal text-[10px]">
                      voz {c.voz === 'eu' ? '"eu"' : '"nós"'}
                    </Badge>
                    <Badge className="font-normal text-[10px] bg-amber-100 text-amber-900 hover:bg-amber-100">
                      {c.status_implementacao === 'pronto'
                        ? 'conectado'
                        : 'sem publicação automática'}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500">{c.perfil_ref}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-slate-500">{c.ativo ? 'ligado' : 'desligado'}</span>
                  <Switch checked={c.ativo} onCheckedChange={(v) => alternar('canais', c.id, v)} />
                </div>
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="calendario" className="space-y-3">
          <p className="text-xs text-slate-500">
            Aprovado fora do dia do calendário espera o próximo dia ativo. É isso que impede
            publicação em rajada.
          </p>
          {cal.map((k) => (
            <Card key={k.id}>
              <CardContent className="p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium w-20">{DIA[k.dia_semana]}</span>
                  <Badge variant="outline" className="font-normal capitalize text-[10px]">
                    {k.formato}
                  </Badge>
                  <Badge variant="outline" className="font-normal capitalize text-[10px]">
                    {k.pilar}
                  </Badge>
                  <span className="text-xs text-slate-500">{k.horario}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-slate-500">{k.ativo ? 'ativo' : 'parado'}</span>
                  <Switch
                    checked={k.ativo}
                    onCheckedChange={(v) => alternar('calendario_publicacao', k.id, v)}
                  />
                </div>
              </CardContent>
            </Card>
          ))}
        </TabsContent>
      </Tabs>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-slate-700">
            O que ainda não está ligado
          </CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-slate-600 space-y-1">
          <p>· Coleta automática de notícia (hoje só a amostra está no banco)</p>
          <p>· Geração de variante por canal</p>
          <p>· Publicação por API em Instagram e LinkedIn</p>
          <p>· Coleta de métrica depois de publicar</p>
        </CardContent>
      </Card>
    </div>
  )
}
