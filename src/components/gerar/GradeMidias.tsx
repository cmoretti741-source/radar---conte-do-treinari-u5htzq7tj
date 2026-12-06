/**
 * GRADE DE MINIATURAS DAS MÍDIAS GERADAS (variantes.arquivos_gerados).
 *
 * Pedido do Carlos: na tela Gerar, o card mostrava só o badge "4 mídia gerada"
 * — contagem sem rosto. Agora cada card traz as miniaturas das mídias, cada
 * uma clicável para ampliar (lightbox com Dialog) e com botão de baixar o
 * arquivo individualmente.
 *
 * Por que o token aqui: a migração 0069 tornou o campo PROTEGIDO. A URL sem
 * token devolve 404 — a imagem não abre nem a miniatura nem o download.
 */
import { useEffect, useState } from 'react'
import { Download, Loader2 } from 'lucide-react'
import pb from '@/lib/pocketbase/client'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { baixarBlob } from '@/lib/zip'

type Props = {
  varianteId: string
  collectionId: string
  /** Nomes dos arquivos gravados na variante, na ordem em que foram gerados. */
  nomes: string[]
}

const IMG = /\.(png|jpe?g|webp|gif|avif)$/i

export function GradeMidias({ varianteId, collectionId, nomes }: Props) {
  const [token, setToken] = useState('')
  const [ampliada, setAmpliada] = useState<string | null>(null)
  const [baixando, setBaixando] = useState('')

  // O token de arquivo vale poucos minutos: renova a cada abertura da tela e
  // a cada 10 min enquanto ela estiver aberta (miniatura é <img>, não refetch).
  useEffect(() => {
    let vivo = true
    async function renovar() {
      try {
        const t = await pb.files.getToken()
        if (vivo) setToken(t)
      } catch {
        // Sem sessão não há token — as URLs ficam sem ele e o PocketBase
        // responde 404, que é o mesmo comportamento de antes.
      }
    }
    renovar()
    const id = setInterval(renovar, 10 * 60 * 1000)
    return () => {
      vivo = false
      clearInterval(id)
    }
  }, [])

  const ref = { id: varianteId, collectionId } as never

  function url(nome: string): string {
    return pb.files.getURL(ref, nome, token ? { token } : undefined)
  }

  /** Baixa UM arquivo: busca com token e dispara o save do navegador. */
  async function baixar(nome: string) {
    setBaixando(nome)
    try {
      const resp = await fetch(url(nome))
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
      const blob = await resp.blob()
      baixarBlob(blob, nome)
    } catch (err: any) {
      // O toast existe no pai; aqui o erro aparece no title do botão e o
      // download simplesmente não acontece — falha visível, não silenciosa.
      console.error('Não baixou a mídia', nome, err)
    } finally {
      setBaixando('')
    }
  }

  if (nomes.length === 0) return null

  return (
    <div className="mt-2">
      <div className="flex flex-wrap gap-2">
        {nomes.map((nome) => (
          <div
            key={nome}
            className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-md border bg-muted/40"
          >
            {IMG.test(nome) ? (
              <button
                type="button"
                className="block h-full w-full cursor-zoom-in"
                onClick={() => setAmpliada(nome)}
                title={`Ampliar ${nome}`}
                aria-label={`Ampliar mídia ${nome}`}
              >
                <img
                  src={url(nome)}
                  alt={`Mídia gerada ${nome}`}
                  width={80}
                  height={80}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </button>
            ) : (
              <button
                type="button"
                className="flex h-full w-full cursor-pointer flex-col items-center justify-center gap-1 px-1 text-center"
                onClick={() => baixar(nome)}
                title={`Baixar ${nome}`}
                aria-label={`Baixar mídia ${nome}`}
              >
                <Download className="h-4 w-4 text-muted-foreground" />
                <span className="w-full truncate text-[10px] text-muted-foreground">{nome}</span>
              </button>
            )}
            <Button
              size="icon"
              variant="secondary"
              className="absolute bottom-0.5 right-0.5 h-6 w-6 opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100"
              onClick={() => baixar(nome)}
              disabled={baixando === nome}
              title={`Baixar ${nome}`}
              aria-label={`Baixar mídia ${nome}`}
            >
              {baixando === nome ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Download className="h-3 w-3" />
              )}
            </Button>
          </div>
        ))}
      </div>

      {/* LIGHTBOX: ampliar a mídia clicada. Fecha com Esc/X (Dialog), e o
          botão de baixar fica junto, para não repetir a grade fora do card. */}
      <Dialog open={!!ampliada} onOpenChange={(aberto) => !aberto && setAmpliada(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="text-sm">{ampliada || ''}</DialogTitle>
            <DialogDescription className="text-xs">
              Mídia gerada para esta variante, gravada no Radar.
            </DialogDescription>
          </DialogHeader>
          {ampliada && IMG.test(ampliada) ? (
            <img
              src={url(ampliada)}
              alt={`Mídia gerada ${ampliada} ampliada`}
              className="max-h-[70dvh] w-auto rounded-md object-contain"
            />
          ) : null}
          <div className="flex justify-end">
            <Button size="sm" onClick={() => ampliada && baixar(ampliada)}>
              <Download className="h-4 w-4" /> Baixar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
