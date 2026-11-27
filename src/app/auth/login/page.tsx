// src/app/auth/login/page.tsx

import { login } from '../actions'
import RutInput from '@/components/ui/RutInput'
import Image from "next/image"
import libro from "@/IMG/librob.png"
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import Link from 'next/link'
interface Props {
  searchParams: Promise<{ error?: string; success?: string }>
}

export default async function LoginPage({ searchParams }: Props) {
  const params = await searchParams

  

  return (
    <div className="min-h-dvh flex items-center justify-center px-4 bg-aq-canvas">

      <div className="w-full max-w-md">

        {/* Header */}
        <div className="text-center mb-8">
          <div className="mx-auto mb-4 w-[76px] h-[76px] rounded-[22px] flex items-center justify-center bg-black/90 overflow-hidden">
            <Image
              src={libro}
              alt="Icono"
              width={40}
              height={40}
              className="object-contain"
            />
          </div>

          <h1 className="text-3xl font-semibold tracking-tight text-aq-ink">
            Aquaria
          </h1>
          <p className="text-sm text-aq-secondary mt-1">
            Sistema de bitácoras operativas
          </p>
        </div>

        {/* Alertas */}
        {(params.error || params.success) && (
          <div className="mb-4 space-y-2">
            {params.error && (
              <div className="flex items-start gap-2 px-4 py-3 rounded-2xl 
                bg-aq-red-soft border border-red-100 shadow-sm">
                
                <AlertCircle size={16} className="text-aq-red mt-[2px]" />
                
                <p className="text-[13px] text-aq-red leading-snug">
                  {decodeURIComponent(params.error)}
                </p>
              </div>
            )}

            {params.success && (
              <div className="flex items-start gap-2 px-4 py-3 rounded-2xl 
                bg-aq-raised border border-aq-line shadow-sm">
                
                <CheckCircle2 size={16} className="text-aq-ink mt-[2px]" />
                
                <p className="text-[13px] text-aq-ink leading-snug">
                  {decodeURIComponent(params.success)}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Card */}
        <div className="bg-aq-surface rounded-[32px] shadow-sm border border-aq-line">

          <form action={login} className="p-6 space-y-5">

            {/* RUT */}
            <div>
              <label className="text-xs font-semibold text-aq-muted uppercase tracking-wider mb-2 block">
                RUT
              </label>

              <div className="bg-aq-canvas rounded-full px-4 focus-within:ring-2 focus-within:ring-black/10 transition">
                <RutInput name="rut" required />
              </div>
            </div>

            {/* Password */}
            <div>
              <label className="text-xs font-semibold text-aq-muted uppercase tracking-wider mb-2 block">
                Contraseña
              </label>

              <input
                type="password"
                name="password"
                placeholder="••••••••"
                required
                autoComplete="current-password"
                className="w-full px-4 py-3 text-[15px] rounded-full bg-aq-canvas outline-none focus:ring-2 focus:ring-black/10 transition"
              />
            </div>

            {/* Botón */}
            <button
              type="submit"
              className="cursor-pointer w-full py-3 rounded-full text-white font-semibold text-[15px] bg-aq-action active:scale-[0.97] transition"
            >
              Ingresar
            </button>
        

          </form>
        </div>

        {/* Footer */}
        <p className="text-center text-sm text-aq-secondary mt-6">
          <Link href="/auth/forgot-password" className="text-aq-ink font-medium hover:underline">
            ¿Olvidaste tu contraseña?
          </Link>
        </p>

      </div>
    </div>
  )
}
