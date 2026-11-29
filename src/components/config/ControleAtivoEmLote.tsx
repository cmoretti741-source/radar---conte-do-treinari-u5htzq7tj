import { Button } from '@/components/ui/button'
import { Power } from 'lucide-react'

// Controle mestre de uma secao com interruptores on-off: liga todos os itens
// quando ha algum desligado, e desliga todos quando todos estao ligados.
export function ControleAtivoEmLote({
  total,
  ligados,
  ocupado,
  onAplicar,
}: {
  total: number
  ligados: number
  ocupado: boolean
  onAplicar: (valor: boolean) => void
}) {
  if (total === 0) return null
  const todosLigados = ligados === total
  const valorAlvo = !todosLigados

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded border bg-muted/40 px-3 py-2">
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {ocupado
          ? 'Gravando todos os itens…'
          : `${ligados} de ${total} ${ligados === 1 ? 'ligado' : 'ligados'}`}
      </p>
      <Button
        variant="outline"
        size="sm"
        className="h-8"
        disabled={ocupado}
        aria-busy={ocupado}
        onClick={() => onAplicar(valorAlvo)}
      >
        <Power className="h-4 w-4 mr-1" aria-hidden="true" />
        {todosLigados ? 'Desligar todos' : 'Ligar todos'}
      </Button>
    </div>
  )
}
