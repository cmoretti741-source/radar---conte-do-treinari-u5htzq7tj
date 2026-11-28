import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import pb from '@/lib/pocketbase/client'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const ABAS = [
  { rota: '/painel', nome: 'Aprovar' },
  { rota: '/painel/aprovados', nome: 'Aprovados' },
  { rota: '/painel/noticias', nome: 'Notícias' },
  { rota: '/painel/disparar', nome: 'Disparar' },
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
    <header className="border-b bg-white">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between py-3">
          <div className="flex items-baseline gap-3">
            <span className="text-lg font-semibold tracking-tight">Radar</span>
            <span className="text-xs text-slate-500 hidden sm:inline">Conteúdo Treinari</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 hidden sm:inline">{email}</span>
            <Link to="/publico" className="text-xs underline text-slate-600">
              Ver página pública
            </Link>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                pb.authStore.clear()
                navigate('/', { replace: true })
              }}
            >
              Sair
            </Button>
          </div>
        </div>
        <nav className="flex gap-1 -mb-px overflow-x-auto">
          {ABAS.map((a) => {
            const ativo =
              a.rota === '/painel' ? pathname === '/painel' : pathname.startsWith(a.rota)
            return (
              <Link
                key={a.rota}
                to={a.rota}
                className={cn(
                  'px-3 py-2 text-sm border-b-2 whitespace-nowrap',
                  ativo
                    ? 'border-slate-900 text-slate-900 font-medium'
                    : 'border-transparent text-slate-500 hover:text-slate-800',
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
