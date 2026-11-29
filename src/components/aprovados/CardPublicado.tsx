import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { FORMATO_LABEL, type Variante } from '@/lib/pocketbase/client'
import { CalendarClock, ExternalLink } from 'lucide-react'

// Props de uma publicacao registrada (registro da colecao "publicacoes").
type Publicacao = {
  id: string
  canal: string
  publicado_em: string
  status: string
  url_post?: string
  expand?: { canal?: { nome: string } }
}

type Props = {
  publicacao: Publicacao
  variante: Variante
}

// Card rico de item ja publicado: canal, formato, data, gancho e texto completo.
export default function CardPublicado({ publicacao, variante }: Props) {
  const canalNome = variante.expand?.canal?.nome || publicacao.expand?.canal?.nome || 'Canal'

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          <Badge variant="outline" className="font-normal">
            {canalNome}
          </Badge>
          <Badge variant="outline" className="font-normal">
            {FORMATO_LABEL[variante.formato] || variante.formato}
          </Badge>
          <Badge className="font-normal bg-sky-600 hover:bg-sky-600 text-[10px]">publicado</Badge>
          <span className="ml-auto text-xs text-slate-500 flex items-center gap-1">
            <CalendarClock className="h-3.5 w-3.5" />
            {publicacao.publicado_em
              ? new Date(publicacao.publicado_em).toLocaleDateString('pt-BR')
              : '—'}
          </span>
        </div>

        <p className="text-sm font-medium text-slate-900 leading-snug">
          {variante.expand?.noticia?.titulo || 'Notícia'}
        </p>

        <Separator />

        <div className="space-y-1">
          <div className="text-[10px] uppercase tracking-wide text-slate-400">Gancho</div>
          <p className="text-sm text-slate-800 bg-slate-50 border rounded p-2">{variante.gancho}</p>
        </div>

        <div className="space-y-1">
          <div className="text-[10px] uppercase tracking-wide text-slate-400">Texto completo</div>
          <p className="whitespace-pre-line text-sm text-slate-700 leading-relaxed">
            {variante.texto}
          </p>
        </div>

        {variante.instrucoes_criativo && (
          <details className="text-sm">
            <summary className="cursor-pointer text-xs text-slate-500 select-none">
              Instruções para o criativo
            </summary>
            <p className="mt-2 whitespace-pre-line text-slate-700 leading-relaxed bg-amber-50 border border-amber-200 rounded p-2">
              {variante.instrucoes_criativo}
            </p>
          </details>
        )}

        {variante.expand?.noticia?.url && (
          <a
            href={variante.expand.noticia.url}
            target="_blank"
            rel="noreferrer"
            className="text-[11px] underline text-slate-500 inline-flex items-center gap-1"
          >
            matéria de origem <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </CardContent>
    </Card>
  )
}
