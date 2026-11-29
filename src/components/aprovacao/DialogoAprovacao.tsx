import { useEffect, useState } from 'react'
import pb, { type Variante } from '@/lib/pocketbase/client'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

// Limite do campo instrucoes_criativo (migration 0029).
const LIMITE_INSTRUCOES = 20000

type Props = {
  variante: Variante
  salvando: boolean
  onFechar: () => void
  onConfirmar: (instrucoes: string) => void
}

// Passo de confirmacao da aprovacao: mostra as instrucoes para o criativo
// pre-preenchidas com a skill do tipo vinculado, editaveis antes de aprovar.
// Montado somente enquanto aberto: cada abertura começa do zero.
export default function DialogoAprovacao({ variante, salvando, onFechar, onConfirmar }: Props) {
  const [texto, setTexto] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [semSkill, setSemSkill] = useState(false)

  useEffect(() => {
    let ativo = true
    async function carregarSkill() {
      setCarregando(true)
      let skill = ''
      if (variante.tipo_criativo) {
        try {
          const tipo = await pb
            .collection('tipos_criativo')
            .getOne<{ skill: string }>(variante.tipo_criativo, { requestKey: null })
          skill = String(tipo.skill || '').trim()
        } catch {
          skill = ''
        }
      }
      if (!ativo) return
      setTexto(skill)
      setSemSkill(skill === '')
      setCarregando(false)
    }
    carregarSkill()
    return () => {
      ativo = false
    }
  }, [variante.id, variante.tipo_criativo])

  const textoLimpo = texto.trim()
  const podeConfirmar =
    !carregando && !salvando && textoLimpo !== '' && texto.length <= LIMITE_INSTRUCOES

  return (
    <Dialog
      open
      onOpenChange={(aberto) => {
        if (!aberto && !salvando) onFechar()
      }}
    >
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Aprovar com instruções para o criativo</DialogTitle>
          <DialogDescription>
            Revise o texto antes de aprovar. Ele vem da Skill do tipo de criativo e é gravado do
            jeito que estiver aqui. Alterar a Skill depois não muda os aprovados.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor={`instrucoes-${variante.id}`}>Instruções para o criativo</Label>
          <Textarea
            id={`instrucoes-${variante.id}`}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            disabled={carregando || salvando}
            maxLength={LIMITE_INSTRUCOES}
            className="min-h-[260px] text-sm leading-relaxed"
            aria-describedby={`contador-instrucoes-${variante.id}`}
          />
          <div className="flex items-center justify-between gap-2">
            {semSkill && !carregando ? (
              <p className="text-xs text-red-700">
                Este tipo de criativo não tem Skill cadastrada. Cadastre em Configuração antes de
                aprovar.
              </p>
            ) : (
              <span />
            )}
            <span
              id={`contador-instrucoes-${variante.id}`}
              className="text-[10px] text-muted-foreground"
            >
              {texto.length} / {LIMITE_INSTRUCOES} caracteres
            </span>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={onFechar} disabled={salvando}>
            Cancelar
          </Button>
          <Button onClick={() => onConfirmar(textoLimpo)} disabled={!podeConfirmar}>
            {salvando ? 'Aprovando…' : 'Aprovar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
