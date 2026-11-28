import { useEffect, useState } from 'react'
import pb, { type Noticia } from '@/lib/pocketbase/client'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ExternalLink } from 'lucide-react'

export default function Noticias() {
  const [noticias, setNoticias] = useState<Noticia[]>([])
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    ;(async () => {
      try {
        const l = await pb.collection('noticias').getFullList<Noticia>({
          sort: '-data_publicacao',
          expand: 'termo',
        })
        setNoticias(l)
      } finally {
        setCarregando(false)
      }
    })()
  }, [])

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Notícias</h2>
        <p className="text-sm text-slate-600">
          O que as fontes trouxeram. A coleta automática ainda está desligada: por enquanto só o
          conteúdo de amostra está aqui.
        </p>
      </div>

      {carregando && <p className="text-sm text-slate-500">Carregando…</p>}

      {!carregando && noticias.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center text-sm text-slate-600">
            Nenhuma notícia ainda. Quando a coleta estiver ligada, as fontes ativas aparecem aqui.
          </CardContent>
        </Card>
      )}

      <div className="space-y-3">
        {noticias.map((n) => (
          <Card key={n.id}>
            <CardContent className="p-4 space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="outline" className="font-normal">
                  {n.fonte}
                </Badge>
                <span className="text-[11px] text-slate-500">
                  {new Date(n.data_publicacao).toLocaleDateString('pt-BR')}
                </span>
                {n.expand?.termo?.nome && (
                  <Badge variant="outline" className="font-normal border-slate-300">
                    {n.expand.termo.nome}
                  </Badge>
                )}
                <span
                  className={`text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded ${
                    n.relevancia === 'alta'
                      ? 'bg-red-100 text-red-800'
                      : n.relevancia === 'media'
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  relevância {n.relevancia}
                </span>
                {n.virou_conteudo && (
                  <Badge className="font-normal bg-emerald-600 hover:bg-emerald-600">
                    virou conteúdo
                  </Badge>
                )}
              </div>

              <p className="text-sm font-medium text-slate-900 leading-snug">{n.titulo}</p>
              <p className="text-sm text-slate-600 leading-snug">{n.resumo}</p>

              <Button
                variant="outline"
                size="sm"
                onClick={() => window.open(n.url, '_blank', 'noopener')}
              >
                Abrir a matéria <ExternalLink className="h-3.5 w-3.5 ml-1" />
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
