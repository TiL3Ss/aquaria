import { redirect } from 'next/navigation'
import { createClient } from '@/db/app-client'
import HistoryClient from './HistoryClient'

export default async function HistoryPage({ searchParams }: {
  searchParams: Promise<{ module?: string; record?: string }>
}) {
  const { module, record } = await searchParams
  const client = await createClient()
  const { data: { user } } = await client.auth.getUser()
  if (!user) redirect('/auth/login')
  if (!module || !/^[a-z0-9-]+$/.test(module)) redirect('/dashboard')
  return <HistoryClient key={module} module={module} userId={user.id} record={record} />
}
