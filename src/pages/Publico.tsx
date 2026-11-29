import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import pb, { ANGULO_LABEL, FORMATO_LABEL } from '@/lib/pocketbase/client'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

type ItemPublico = {
  id: string
  titulo: string
  texto: string
  gancho: string
  formato: string
  angulo: string
  hashtags: string
  publicado_em: string
  canal: string
  url_post: string
}

// Esta pagina nao le colecao nenhuma. Ela chama UMA rota publica do backend,
// que so devolve o que ja foi publicado de cliente marcado como publico.
export default function Publico() {
  const [itens, setItens] = useState<ItemPublico[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')

  useEffect(() => {
    ;(async () => {
      try {
        const resp: any = await pb.send('/backend/v1/publico/publicacoes', { method: 'GET' })
        setItens(Array.isArray(resp?.itens) ? resp.itens : [])
      } catch {
        setErro('Não consegui carregar as publicações agora.')
      } finally {
        setCarregando(false)
      }
    })()
  }, [])

  return (
    <div className="min-h-dvh bg-secondary/50">
      <div className="container mx-auto max-w-3xl px-4 py-10 space-y-6">
        {/* Caminho de volta. Esta pagina abria sem nenhuma saida: quem tivesse
            logado so voltava pelo botao do navegador, e quem chegasse por link
            direto ficava preso. Em 29/11 o Carlos reportou exatamente isso. */}
        {pb.authStore.isValid && (
          <Link to="/painel">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4 mr-1" />
              Voltar ao painel
            </Button>
          </Link>
        )}

        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Publicações</h1>
          <p className="text-sm text-muted-foreground">
            O que já saiu. Só material publicado aparece aqui.
          </p>
        </div>

        {carregando && <p className="text-sm text-muted-foreground">Carregando…</p>}
        {erro && <p className="text-sm text-red-700">{erro}</p>}

        {!carregando && itens.length === 0 && !erro && (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Nada publicado ainda.
            </CardContent>
          </Card>
        )}

        <div className="space-y-4">
          {itens.map((i) => (
            <Card key={i.id}>
              <CardContent className="p-5 space-y-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline" className="font-normal">
                    {i.canal}
                  </Badge>
                  <Badge variant="outline" className="font-normal">
                    {FORMATO_LABEL[i.formato] || i.formato}
                  </Badge>
                  <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                    {ANGULO_LABEL[i.angulo] || i.angulo}
                  </span>
                  {i.publicado_em && (
                    <span className="text-[11px] text-muted-foreground">
                      {new Date(i.publicado_em).toLocaleDateString('pt-BR')}
                    </span>
                  )}
                </div>
                <p className="text-sm font-medium text-foreground">{i.titulo}</p>
                <p className="text-sm text-foreground/90 whitespace-pre-line leading-relaxed">
                  {i.texto}
                </p>
                {i.hashtags && <p className="text-xs text-muted-foreground">{i.hashtags}</p>}
                {i.url_post && (
                  <a
                    className="text-xs underline text-muted-foreground hover:text-brand-foreground"
                    href={i.url_post}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Ver no perfil
                  </a>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  )
}
