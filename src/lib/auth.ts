import { db } from './db'
import bcrypt from 'bcryptjs'

export const ROLES = {
  PROPIETARIO: 'propietario',
  ADMIN_LIMITADO: 'admin_limitado',
} as const

export type Role = (typeof ROLES)[keyof typeof ROLES]

export const ROLE_LABELS: Record<Role, string> = {
  propietario: 'Propietario',
  admin_limitado: 'Administrador',
}

export async function verifyPassword(plain: string, hash?: string | null) {
  if (!hash) return false
  return bcrypt.compare(plain, hash)
}

export async function hashPassword(plain: string) {
  return bcrypt.hash(plain, 10)
}

// Seed initial users if none exist; also cleans up legacy roles that are no longer used.
export async function seedIfEmpty() {
  // Clean up legacy 'produccion' users from earlier versions
  await db.user.deleteMany({ where: { role: 'produccion' } })

  const count = await db.user.count()
  if (count > 0) {
    // Ensure the admin user has the correct display name in case it was created with an older label
    await db.user.updateMany({
      where: { role: ROLES.ADMIN_LIMITADO },
      data: { displayName: 'Administrador' },
    })
    return
  }

  const defaultPasswordHash = await hashPassword('admin123')

  await db.user.createMany({
    data: [
      {
        role: ROLES.PROPIETARIO,
        username: 'propietario',
        displayName: 'Propietario',
        passwordHash: defaultPasswordHash,
      },
      {
        role: ROLES.ADMIN_LIMITADO,
        username: 'admin',
        displayName: 'Administrador',
        passwordHash: defaultPasswordHash,
      },
    ],
  })

  // Default settings
  await db.setting.createMany({
    data: [
      { key: 'empresa_nombre', value: 'Aqua Vita' },
      { key: 'empresa_moneda', value: 'BOB' },
    ],
  })

  console.log('[seed] Created default users (propietario/admin) with password admin123')
}

export async function getUserByUsername(username: string) {
  return db.user.findUnique({ where: { username } })
}

export async function updateUserPassword(userId: string, newPassword: string) {
  const passwordHash = await hashPassword(newPassword)
  await db.user.update({
    where: { id: userId },
    data: { passwordHash },
  })
  return { updated: true }
}
