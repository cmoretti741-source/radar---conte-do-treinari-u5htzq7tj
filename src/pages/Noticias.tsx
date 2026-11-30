import { useEffect, useState } from 'react'
import pb, {
  ANGULO_LABEL,
  FORMATO_LABEL,
  STATUS_LABEL,
  type Noticia,
  type Variante,
} from '@/lib/pocketbase/client'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ExternalLink } from 'lucide-react'

type NoticiaComVariantes = Noticia & { variantes: Variante[] }

/** Contagem de palavras para mostrar o tamanho ao lado do tipo de criativo. */
function contarPalavras(t?: string): number {
  return String(t || '')
    .split(/\s+/)
    .filter((p) => p.length > 0).length
}

export default function Noticias() {
  const [noticias, setNoticias] = useState<NoticiaComVariantes[]>([])
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    ;(async () => {
      try {
        const [lista, variantes] = await Promise.all([
          pb.collection('noticias').getFullList<Noticia>({
            sort: '-data_publicacao',
            expand: 'termo',
          }),
          pb.collection('variantes').getFullList<Variante>({ expand: 'canal' }),
        ])

        const porNoticia: Record<string, Variante[]> = {}
        variantes.forEach((v) => {
          if (!porNoticia[v.noticia]) porNoticia[v.noticia] = []
          porNoticia[v.noticia].push(v)
        })

        setNoticias(lista.map((n) => ({ ...n, variantes: porNoticia[n.id] || [] })))
      } finally {
        setCarregando(false)
      }
    })()
  }, [])

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Notícias</h2>
        <p className="text-sm text-muted-foreground">
          O fato e, dentro dele, os textos que nasceram dele. Uma notícia rende vários posts — é
          essa ligação que, meses depois, diz qual assunto rendeu.
        </p>
      </div>

      {carregando && <p className="text-sm text-muted-foreground">Carregando…</p>}

      {!carregando && noticias.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Nenhuma notícia ainda. Rode um disparo para buscar.
          </CardContent>
        </Card>
      )}

      <div className="space-y-3">
        {noticias.map((n) => (
          <Card key={n.id}>
            <CardContent className="p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="outline" className="font-normal">
                  {n.fonte}
                </Badge>
                <span className="text-[11px] text-muted-foreground">
                  {new Date(n.data_publicacao).toLocaleDateString('pt-BR')}
                </span>
                {n.expand?.termo?.nome && (
                  <Badge variant="outline" className="font-normal">
                    {n.expand.termo.nome}
                  </Badge>
                )}
                <span
                  className={`text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded ${
                    n.relevancia === 'alta'
                      ? 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200'
                      : n.relevancia === 'media'
                        ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200'
                        : 'bg-muted text-muted-foreground'
                  }`}
                >
                  relevância {n.relevancia}
                </span>
              </div>

              <p className="text-sm font-medium text-foreground leading-snug">{n.titulo}</p>
              <p className="text-sm text-muted-foreground leading-snug">{n.resumo}</p>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => window.open(n.url, '_blank', 'noopener')}
                >
                  Abrir a matéria <ExternalLink className="h-3.5 w-3.5 ml-1" />
                </Button>
                <span className="text-xs text-muted-foreground">
                  {n.variantes.length === 0
                    ? 'nenhum texto gerado ainda'
                    : `${n.variantes.length} texto(s) nasceram desta notícia`}
                </span>
              </div>

              {n.variantes.length > 0 && (
                <div className="border-t pt-2 space-y-3">
                  {n.variantes.map((v) => (
                    <div key={v.id} className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <Badge variant="outline" className="font-normal shrink-0 text-[10px]">
                          {v.expand?.canal?.nome || 'canal'}
                        </Badge>
                        <Badge variant="outline" className="font-normal shrink-0 text-[10px]">
                          {FORMATO_LABEL[v.formato] || v.formato}
                        </Badge>
                        <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                          {ANGULO_LABEL[v.angulo] || v.angulo}
                        </span>
                        <span
                          className={`shrink-0 text-[10px] px-1.5 py-0.5 rounded ${
                            v.status === 'publicado'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'
                              : v.status === 'aprovado'
                                ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200'
                                : v.status === 'descartado'
                                  ? 'bg-muted text-muted-foreground'
                                  : 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200'
                          }`}
                        >
                          {STATUS_LABEL[v.status] || v.status}
                        </span>
                        <span className="text-[10px] text-muted-foreground shrink-0">
                          {contarPalavras(v.texto)} palavras
                        </span>
                      </div>

                      {/* O TEXTO GERADO, AQUI. Este é o card da NOTÍCIA: ele
                          mostra o fato e, logo abaixo, o que nasceu do fato.
                          Mostrar só o gancho cortado obrigava a abrir outra
                          tela para julgar o texto — e a pergunta "onde está o
                          texto que ele vai gerar?" era justa. */}
                      <p className="text-xs font-medium text-foreground bg-secondary border rounded-md p-2 leading-snug">
                        {v.gancho}
                      </p>

                      <details className="text-sm">
                        <summary className="cursor-pointer text-[11px] text-muted-foreground select-none">
                          Ver o texto completo
                        </summary>
                        <p className="mt-2 whitespace-pre-line text-foreground/90 text-xs leading-relaxed">
                          {v.texto}
                        </p>
                        {v.hashtags && (
                          <p className="mt-2 text-[11px] text-muted-foreground">{v.hashtags}</p>
                        )}
                      </details>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
