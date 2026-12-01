// Grade de vínculo REDE × TIPO DE CRIATIVO.
//
// Por que uma tela própria em vez do CRUD genérico: o vínculo é uma grade de
// marcar, não uma lista de registros. Numa lista, "Instagram aceita artigo"
// vira uma linha que ele precisa criar, e "LinkedIn recusa Reels" não existe
// como linha nenhuma — ausência não se vê. Na grade, o que está desligado
// aparece desligado.
//
// Decisão do Carlos (01/12): é ELE quem define o que publica em cada rede.
// Esta tela é onde ele define isso; o gerador consulta antes de criar o card.
import { useEffect, useMemo, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { Card, CardContent } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Loader2, AlertTriangle, Info } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'

type Tipo = { id: string; nome: string; saida: string; ativo: boolean }
type Vinculo = { id: string; tipo_rede: string; tipo_criativo: string; ativo: boolean }

const REDES = ['instagram', 'linkedin', 'facebook', 'youtube'] as const
const ROTULO_REDE: Record<string, string> = {
  instagram: 'Instagram',
  linkedin: 'LinkedIn',
  facebook: 'Facebook',
  youtube: 'YouTube',
}

export function GradeRedeTipos() {
  const { toast } = useToast()
  const [tipos, setTipos] = useState<Tipo[]>([])
  const [vinculos, setVinculos] = useState<Vinculo[]>([])
  const [clienteId, setClienteId] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  // Linha em gravação: desabilita só aquele switch, não a grade toda.
  const [gravando, setGravando] = useState('')

  useEffect(() => {
    ;(async () => {
      setCarregando(true)
      setErro('')
      try {
        let cid = ''
        const cl = await pb.collection('clientes').getFullList({ filter: 'tipo = "proprio"' })
        if (cl.length > 0) cid = cl[0].id
        setClienteId(cid)

        const [ts, vs] = await Promise.all([
          pb.collection('tipos_criativo').getFullList({ requestKey: null }),
          pb.collection('rede_tipos').getFullList({ requestKey: null }),
        ])
        setTipos(
          (ts as any[])
            .map((t) => ({
              id: t.id,
              nome: String(t.nome || ''),
              saida: String(t.saida || ''),
              ativo: !!t.ativo,
            }))
            .sort((a, b) => a.nome.localeCompare(b.nome)),
        )
        setVinculos(
          (vs as any[]).map((v) => ({
            id: v.id,
            tipo_rede: String(v.tipo_rede || ''),
            tipo_criativo: String(v.tipo_criativo || ''),
            ativo: !!v.ativo,
          })),
        )
      } catch (e: any) {
        setErro(e?.response?.message || e?.message || 'O servidor recusou a consulta.')
      } finally {
        setCarregando(false)
      }
    })()
  }, [])

  /** O vínculo deste par, se já existe. */
  function acharVinculo(rede: string, tipoId: string): Vinculo | undefined {
    return vinculos.find((v) => v.tipo_rede === rede && v.tipo_criativo === tipoId)
  }

  /**
   * Liga/desliga um par.
   *
   * Desligar NÃO apaga a linha: marca ativo=false. Isso preserva a informação
   * de que aquele par já foi considerado e foi recusado de propósito, em vez
   * de virar ausência — e evita recriar registro a cada clique.
   */
  async function alternar(rede: string, tipoId: string, ligado: boolean) {
    const chave = rede + ':' + tipoId
    setGravando(chave)
    try {
      const existente = acharVinculo(rede, tipoId)
      if (existente) {
        await pb.collection('rede_tipos').update(existente.id, { ativo: ligado })
        setVinculos((vs) => vs.map((v) => (v.id === existente.id ? { ...v, ativo: ligado } : v)))
      } else {
        const novo: any = await pb.collection('rede_tipos').create({
          cliente: clienteId,
          tipo_rede: rede,
          tipo_criativo: tipoId,
          ativo: ligado,
          observacao: 'Definido na tela Rede x Tipos.',
        })
        setVinculos((vs) => [
          ...vs,
          { id: novo.id, tipo_rede: rede, tipo_criativo: tipoId, ativo: ligado },
        ])
      }
    } catch (e: any) {
      toast({
        title: 'Não salvou',
        description: e?.response?.message || e?.message || 'Tente de novo.',
      })
    } finally {
      setGravando('')
    }
  }

  // Quantos tipos ativos cada rede aceita — o número que importa para saber se
  // uma rede ficou sem nenhum formato utilizável.
  const porRede = useMemo(() => {
    const m: Record<string, number> = {}
    REDES.forEach((r) => {
      m[r] = vinculos.filter((v) => v.tipo_rede === r && v.ativo).length
    })
    return m
  }, [vinculos])

  const redeVazia = REDES.filter((r) => porRede[r] === 0)

  if (carregando) {
    return (
      <Card>
        <CardContent className="py-10 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando o vínculo…
        </CardContent>
      </Card>
    )
  }

  if (erro) {
    return (
      <Alert variant="destructive">
        <AlertTriangle className="h-4 w-4" />
        <AlertDescription>
          {erro}
          <Button variant="outline" size="sm" className="ml-3" onClick={() => location.reload()}>
            Recarregar
          </Button>
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600 max-w-3xl">
        O que cada rede aceita publicar. Marcado = o gerador pode criar esse tipo para um canal
        dessa rede. Desmarcado = o card não nasce, e a mensagem diz onde ligar. É esta tabela que
        decide — não existe regra fixa no código.
      </p>

      {redeVazia.length > 0 && (
        <Alert>
          <Info className="h-4 w-4" />
          <AlertDescription>
            <strong>{redeVazia.map((r) => ROTULO_REDE[r]).join(', ')}</strong> está sem nenhum tipo
            ligado. Se houver um canal ativo nessa rede, nenhum criativo será gerado para ele.
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-slate-50">
                <th className="text-left font-medium p-3 sticky left-0 bg-slate-50">Tipo</th>
                {REDES.map((r) => (
                  <th key={r} className="p-3 text-center font-medium whitespace-nowrap">
                    {ROTULO_REDE[r]}
                    <div className="text-[10px] font-normal text-slate-500 mt-0.5">
                      {porRede[r]} tipo(s)
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tipos.map((t) => (
                <tr key={t.id} className="border-b last:border-0 hover:bg-slate-50/60">
                  <td className="p-3 sticky left-0 bg-white">
                    <div className="flex items-center gap-2">
                      <span className="font-medium capitalize">{t.nome}</span>
                      {!t.ativo && (
                        <Badge variant="outline" className="text-[10px] font-normal">
                          tipo desligado
                        </Badge>
                      )}
                    </div>
                    {t.saida && <div className="text-[11px] text-slate-500">{t.saida}</div>}
                  </td>
                  {REDES.map((r) => {
                    const v = acharVinculo(r, t.id)
                    const chave = r + ':' + t.id
                    return (
                      <td key={r} className="p-3 text-center">
                        <div className="flex justify-center">
                          {gravando === chave ? (
                            <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                          ) : (
                            <Switch
                              checked={!!v?.ativo}
                              onCheckedChange={(ligado) => alternar(r, t.id, ligado)}
                            />
                          )}
                        </div>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <p className="text-xs text-slate-500">
        Instagram não aceita Artigo — texto longo não tem lugar no feed. O vínculo impede que ele
        seja gerado para lá, em vez de confiar que alguém vai lembrar.
      </p>
    </div>
  )
}
