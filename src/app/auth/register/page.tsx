// src/app/auth/register/page.tsx

import { register as registerAction } from '../actions'
import RutInput from '@/components/ui/RutInput'
import AccessCodeGate from '@/components/ui/AccessCodeGate'
import Link from 'next/link'
import { AlertCircle, UserPlus, ChevronLeft } from 'lucide-react'

interface Props {
  searchParams: Promise<{ error?: string }>
}

export default async function RegisterPage({ searchParams }: Props) {
  const params = await searchParams

  return (
    <AccessCodeGate>
    <div className="min-h-dvh flex items-center justify-center px-4 bg-aq-canvas">

      <div className="w-full max-w-md">

        {/* Header */}
        <br></br>
        <div className="text-center mb-8">
          <div className="mx-auto mb-4 w-[76px] h-[76px] rounded-[22px] flex items-center justify-center bg-black/90">
            <UserPlus size={30} className="text-white" />
          </div>

          <h1 className="text-3xl font-semibold tracking-tight text-aq-ink">
            Crear cuenta
          </h1>
          <p className="text-sm text-aq-secondary mt-1">
            Completa tus datos para registrarte
          </p>
        </div>

        {/* Alerta */}
        {params.error && (
          <div className="mb-4 flex items-start gap-2 px-4 py-3 rounded-2xl
            bg-aq-red-soft border border-red-100 shadow-sm">
            <AlertCircle size={16} className="text-aq-red mt-[2px] flex-shrink-0" />
            <p className="text-[13px] text-aq-red leading-snug">
              {decodeURIComponent(params.error)}
            </p>
          </div>
        )}

        {/* Card */}
        <div className="bg-aq-surface rounded-[32px] shadow-sm border border-aq-line">
          <form action={registerAction} className="p-6 space-y-5">

            {/* Nombre */}
            <div>
              <label className="text-xs font-semibold text-aq-muted uppercase tracking-wider mb-2 block">
                Nombre completo
              </label>
              <input
                type="text"
                name="full_name"
                placeholder="Nombre Completo"
                required
                autoComplete="name"
                className="w-full px-4 py-3 text-[15px] rounded-full bg-aq-canvas outline-none focus:ring-2 focus:ring-black/10 transition placeholder-gray-400 text-aq-ink"
              />
            </div>

            {/* RUT */}
            <div>
              <label className="text-xs font-semibold text-aq-muted uppercase tracking-wider mb-2 block">
                RUT
              </label>
              <div className="bg-aq-canvas rounded-full px-4 focus-within:ring-2 focus-within:ring-black/10 transition">
                <RutInput name="rut" required />
              </div>
            </div>

            {/* Email */}
            <div>
              <label className="text-xs font-semibold text-aq-muted uppercase tracking-wider mb-2 block">
                Correo electrónico
              </label>
              <input
                type="email"
                name="email"
                placeholder="nombre@empresa.cl"
                required
                autoComplete="email"
                className="w-full px-4 py-3 text-[15px] rounded-full bg-aq-canvas outline-none focus:ring-2 focus:ring-black/10 transition placeholder-gray-400 text-aq-ink"
              />
            </div>

            {/* Contraseña */}
            <div>
              <label className="text-xs font-semibold text-aq-muted uppercase tracking-wider mb-2 block">
                Contraseña
              </label>
              <input
                type="password"
                name="password"
                placeholder="Mínimo 8 caracteres"
                required
                minLength={8}
                autoComplete="new-password"
                className="w-full px-4 py-3 text-[15px] rounded-full bg-aq-canvas outline-none focus:ring-2 focus:ring-black/10 transition placeholder-gray-400 text-aq-ink"
              />
            </div>

            {/* Botón */}
            <button
              type="submit"
              className="cursor-pointer w-full py-3 rounded-full text-white font-semibold text-[15px] bg-aq-action active:scale-[0.97] transition"
            >
              Crear cuenta
            </button>

          </form>
        </div>

        {/* Footer */}
        <p className="text-center text-sm text-aq-secondary mt-6 flex items-center justify-center gap-1">
          <ChevronLeft size={14} className="text-aq-muted" />
          <Link href="/auth/login" className="font-semibold text-aq-ink">
            Volver a iniciar sesión
          </Link>
        </p>
        <br></br>
      </div>
    </div>
    </AccessCodeGate>
  )
}