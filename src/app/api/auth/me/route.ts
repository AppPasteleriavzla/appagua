import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/session'
import { seedIfEmpty } from '@/lib/auth'

export async function GET() {
  await seedIfEmpty()
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ user: null }, { status: 200 })
  }
  return NextResponse.json({ user })
}
