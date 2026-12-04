import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import pb from '@/lib/pocketbase/client'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import versaoPacote from '../../package.json'

const VERSAO: string = versaoPacote.version

const ABAS = [
  { rota: '/painel', nome: 'Aprovar' },
  { rota: '/painel/gerar', nome: 'Gerar' },
  { rota: '/painel/aprovados', nome: 'Aprovados' },
  { rota: '/painel/noticias', nome: 'Notícias' },
  { rota: '/painel/disparar', nome: 'Disparar' },
  { rota: '/painel/escolha', nome: 'Escolha do dia' },
  { rota: '/painel/motores', nome: 'Motores de mídia' },
  { rota: '/painel/correcao', nome: 'Score de correção' },
  { rota: '/painel/config', nome: 'Configuração' },
]

export default function RadarHeader() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [email, setEmail] = useState('')

  useEffect(() => {
    const r: any = pb.authStore.record
    setEmail(r?.email || '')
  }, [])

  if (!pb.authStore.isValid) return null

  return (
    <header className="sticky top-0 z-40 bg-primary text-primary-foreground shadow-sm">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between py-3">
          <div className="flex items-baseline gap-3">
            <span className="text-lg font-bold tracking-tight">Radar</span>
            <span className="text-xs text-primary-foreground/70 hidden sm:inline">
              Conteúdo Treinari
            </span>
            <span
              className="text-[10px] text-primary-foreground/50 hidden sm:inline"
              aria-label={`Versão do sistema ${VERSAO}`}
            >
              v{VERSAO}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-primary-foreground/70 hidden sm:inline">{email}</span>
            <Link
              to="/publico"
              className="text-xs underline underline-offset-4 text-primary-foreground/90 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded"
            >
              Ver página pública
            </Link>
            <Button
              variant="outline"
              size="sm"
              className="border-primary-foreground/40 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
              onClick={() => {
                pb.authStore.clear()
                navigate('/', { replace: true })
              }}
            >
              Sair
            </Button>
          </div>
        </div>
        <nav className="flex gap-1 -mb-px overflow-x-auto" aria-label="Principal">
          {ABAS.map((a) => {
            const ativo =
              a.rota === '/painel' ? pathname === '/painel' : pathname.startsWith(a.rota)
            return (
              <Link
                key={a.rota}
                to={a.rota}
                className={cn(
                  'px-3 py-2 text-sm border-b-2 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-t',
                  ativo
                    ? 'border-brand text-primary-foreground font-semibold'
                    : 'border-transparent text-primary-foreground/70 hover:text-primary-foreground',
                )}
              >
                {a.nome}
              </Link>
            )
          })}
        </nav>
      </div>
    </header>
  )
}
