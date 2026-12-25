// src/app/auth/actions.ts

'use server'

import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { runAuthAction } from '@/lib/auth-action'
import { usesTurso } from '@/db/queries'
import { usesTursoAuth } from '@/db/app-client'
import { eq } from 'drizzle-orm'
import { getDb } from '@/db'
import { profiles } from '../../../turso-fase1/src/db/schema'
import { user as authUser } from '../../../turso-fase1/src/db/auth-schema'
import { canRegister, grantRegistrationAccess, matchesSecret } from '@/lib/register-access'
import { cleanRut, validateRut } from '@/lib/rut'


export async function login(formData: FormData) {
  ;(await cookies()).delete('aq_board')
  const rut = String(formData.get('rut') ?? '')
  const password = String(formData.get('password') ?? '')
  const cleanedRut = cleanRut(rut)

  if (!validateRut(cleanedRut)) {
    redirect('/auth/login?error=RUT+inválido')
  }

  if (usesTursoAuth()) {
    const response = await runAuthAction('sign-in/username', { username: cleanedRut.toLowerCase(), password, callbackURL: '/auth/login?success=Correo+confirmado' })
    if (response.status === 429) redirect('/auth/login?error=Demasiados+intentos.+Intenta+más+tarde.')
    if (!response.ok) {
      const failure: { code?: string } | null = await response.json().catch(() => null)
      if (failure?.code === 'EMAIL_NOT_VERIFIED') {
        redirect('/auth/login?error=Revisa+tu+correo+para+confirmar+la+cuenta')
      }
      if (failure?.code === 'INVALID_ORIGIN') {
        redirect('/auth/login?error=Abre+Aquaria+desde+su+enlace+de+Vercel+e+intenta+de+nuevo')
      }
      redirect('/auth/login?error=RUT+o+contraseña+incorrectos')
    }
    const result: { user: { id: string; email: string; name: string } } = await response.json()
    const db = getDb()
    try {
      await db.insert(profiles).values({
        id: result.user.id, email: result.user.email, full_name: result.user.name, rut: cleanedRut,
      }).onConflictDoNothing({ target: profiles.id })
    } catch (error) {
      console.error('No se pudo preparar el perfil de Aquaria', error)
      await runAuthAction('sign-out', {})
      redirect('/auth/login?error=No+se+pudo+preparar+el+perfil')
    }
    revalidatePath('/', 'layout')
    redirect('/dashboard')
  }

  const supabase = await createClient()
  const { data: email } = await supabase
    .rpc('get_email_by_rut', { p_rut: cleanedRut })

  if (!email) {
    redirect('/auth/login?error=RUT+no+registrado+en+el+sistema')
  }

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) {
    redirect('/auth/login?error=Contraseña+incorrecta')
  }

  revalidatePath('/', 'layout')
  redirect('/dashboard')
}

export async function register(formData: FormData) {
  const fullName = (formData.get('full_name') as string)?.trim()
  const rut = String(formData.get('rut') ?? '')
  const email = (formData.get('email') as string)?.trim()
  const password = String(formData.get('password') ?? '')
  const cleanedRut = cleanRut(rut)

  if (!validateRut(cleanedRut)) redirect('/auth/register?error=RUT+inválido')
  if (!fullName) redirect('/auth/register?error=El+nombre+es+obligatorio')
  if (!email || !email.includes('@')) redirect('/auth/register?error=Correo+inválido')
  if (password.length < 8) redirect('/auth/register?error=Contraseña+mínimo+8+caracteres')

  if (usesTurso()) {
    if (!usesTursoAuth() || !(await canRegister())) redirect('/auth/register?error=Ingresa+el+código+de+acceso')
    const response = await runAuthAction('sign-up/email', {
      name: fullName, email, password, username: cleanedRut.toLowerCase(), displayUsername: cleanedRut,
      callbackURL: '/auth/login?success=Correo+confirmado',
    })
    if (response.status === 429) redirect('/auth/register?error=Demasiados+intentos.+Intenta+más+tarde.')
    if (!response.ok) redirect('/auth/register?error=No+se+pudo+crear+la+cuenta.+Revisa+los+datos+ingresados.')
    redirect('/auth/login?success=Revisa+tu+correo+para+confirmar+la+cuenta')
  }

  const supabase = await createClient()
  const { data: existing } = await supabase
    .from('profiles')
    .select('id')
    .eq('rut', cleanedRut)
    .maybeSingle()

  if (existing) redirect('/auth/register?error=Este+RUT+ya+está+registrado')

  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName, rut: cleanedRut } },
  })

  if (error) redirect(`/auth/register?error=${encodeURIComponent(error.message)}`)

  redirect('/auth/login?success=Cuenta+creada.+Revisa+tu+correo+para+confirmar.')
}

export async function logout() {
  ;(await cookies()).delete('aq_board')
  if (usesTursoAuth()) {
    await runAuthAction('sign-out', {})
  } else {
    const supabase = await createClient()
    await supabase.auth.signOut()
  }
  revalidatePath('/', 'layout')
  redirect('/auth/login')
}

//Block de código para verificar el código de acceso en AccessCodeGate
export async function verifyAccessCode(code: string): Promise<{ ok: boolean }> {
  const expected = process.env.REGISTER_ACCESS_CODE
  if (!expected) {
    console.error('[verifyAccessCode] REGISTER_ACCESS_CODE no está definido en .env')
    return { ok: false }
  }
  const ok = typeof code === 'string' && matchesSecret(code, expected)
  if (ok && usesTursoAuth()) await grantRegistrationAccess()
  return { ok }
}

// Reset password flow

export async function forgotPassword(formData: FormData) {
  const rut = String(formData.get('rut') ?? '')
  const cleanedRut = cleanRut(rut)

  if (!validateRut(cleanedRut)) {
    redirect('/auth/forgot-password?error=RUT+inválido')
  }

  if (usesTursoAuth()) {
    const [registered] = await getDb().select({ email: authUser.email })
      .from(authUser).where(eq(authUser.username, cleanedRut.toLowerCase())).limit(1)
    if (registered) {
      const response = await runAuthAction('request-password-reset', {
        email: registered.email, redirectTo: '/auth/reset-password',
      })
      if (response.status === 429) redirect('/auth/forgot-password?error=Demasiados+intentos.+Intenta+más+tarde.')
    }
    redirect('/auth/forgot-password?success=Si+el+RUT+está+registrado,+recibirás+un+enlace')
  }

  const supabase = await createClient()
  const { data: email } = await supabase
    .rpc('get_email_by_rut', { p_rut: cleanedRut })

  if (!email) {
    redirect('/auth/forgot-password?error=RUT+no+registrado+en+el+sistema')
  }

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/reset-password`,
  })

  if (error) {
    redirect(`/auth/forgot-password?error=${encodeURIComponent(error.message)}`)
  }

  redirect('/auth/forgot-password?success=Revisa+tu+correo+para+restablecer+tu+contraseña')
}

export async function resetPassword(formData: FormData) {
  const password = String(formData.get('password') ?? '')
  const confirm = String(formData.get('confirm') ?? '')
  const token = String(formData.get('token') ?? '')
  const retry = usesTursoAuth() && token ? 'token=' + encodeURIComponent(token) + '&' : ''

  if (password.length < 8) {
    redirect('/auth/reset-password?' + retry + 'error=Contraseña+mínimo+8+caracteres')
  }

  if (password !== confirm) {
    redirect('/auth/reset-password?' + retry + 'error=Las+contraseñas+no+coinciden')
  }

  if (usesTursoAuth()) {
    if (!token) redirect('/auth/forgot-password?error=Solicita+un+nuevo+enlace')
    const response = await runAuthAction('reset-password', { token, newPassword: password })
    if (!response.ok) redirect('/auth/forgot-password?error=El+enlace+no+es+válido+o+ha+expirado')
    redirect('/auth/login?success=Contraseña+actualizada+exitosamente')
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.updateUser({ password })

  if (error) {
    redirect(`/auth/reset-password?error=${encodeURIComponent(error.message)}`)
  }

  redirect('/auth/login?success=Contraseña+actualizada+exitosamente')
}
