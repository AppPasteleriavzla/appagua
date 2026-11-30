import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server'
import type {
  RegistrationResponseJSON,
  AuthenticationResponseJSON,
} from '@simplewebauthn/server'
import { db } from './db'

// Expected origin for WebAuthn. We support localhost dev and the preview domain.
const rpID = process.env.WEBAUTHN_RP_ID || 'localhost'
const origins = (process.env.WEBAUTHN_ORIGIN || 'http://localhost:3000')
  .split(',')
  .map((o) => o.trim())

// Also include preview-z variants just in case
const allOrigins = Array.from(
  new Set([
    ...origins,
    'http://localhost:3000',
    'https://localhost:3000',
  ]),
)

export async function createRegistrationOptions(userId: string, username: string) {
  // Get existing credentials so the user doesn't register the same authenticator twice
  const existing = await db.credential.findMany({ where: { userId } })
  const excludeCredentials = existing.map((c) => ({
    id: c.credentialId,
    type: 'public-key' as const,
    transports: c.transports.split(',').filter(Boolean) as AuthenticatorTransport[],
  }))

  const options = await generateRegistrationOptions({
    rpName: 'Aqua Vita',
    rpID,
    userName: username,
    timeout: 60_000,
    attestationType: 'none',
    authenticatorSelection: {
      residentKey: 'preferred',
      userVerification: 'preferred',
      authenticatorAttachment: 'platform', // prefer built-in biometrics (Touch ID / Windows Hello)
    },
    excludeCredentials,
  })

  await db.pendingChallenge.create({
    data: {
      challenge: options.challenge,
      userId,
      purpose: 'register',
    },
  })

  return options
}

export async function verifyRegistration(
  userId: string,
  response: RegistrationResponseJSON,
) {
  // Find the most recent pending register challenge for this user
  const pending = await db.pendingChallenge.findFirst({
    where: { userId, purpose: 'register' },
    orderBy: { createdAt: 'desc' },
  })
  if (!pending) {
    throw new Error('No hay desafño pendiente de registro')
  }

  let verification
  try {
    verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: pending.challenge,
      expectedOrigin: allOrigins,
      expectedRPID: rpID,
      requireUserVerification: false,
    })
  } finally {
    // Cleanup pending challenge
    await db.pendingChallenge.delete({ where: { id: pending.id } })
  }

  if (!verification.verified || !verification.registrationInfo) {
    throw new Error('No se pudo verificar el registro biométrico')
  }

  const info = verification.registrationInfo
  const credentialId = Buffer.from(info.credentialID).toString('base64url')
  const publicKey = Buffer.from(info.credentialPublicKey).toString('base64url')

  await db.credential.create({
    data: {
      userId,
      credentialId,
      publicKey,
      counter: info.counter || 0,
      transports: (info.credentialDeviceType ? '' : ''),
      deviceType: info.credentialDeviceType,
    },
  })

  return { verified: true, credentialId }
}

export async function createAuthenticationOptions(username?: string) {
  let existing: { credentialId: string; transports: string }[] = []

  if (username) {
    const user = await db.user.findUnique({ where: { username } })
    if (user) {
      const creds = await db.credential.findMany({ where: { userId: user.id } })
      existing = creds.map((c) => ({
        credentialId: c.credentialId,
        transports: c.transports,
      }))
    }
  }

  const options = await generateAuthenticationOptions({
    rpID,
    timeout: 60_000,
    allowCredentials: existing.map((c) => ({
      id: c.credentialId,
      type: 'public-key' as const,
      transports: c.transports.split(',').filter(Boolean) as AuthenticatorTransport[],
    })),
    userVerification: 'preferred',
  })

  await db.pendingChallenge.create({
    data: {
      challenge: options.challenge,
      userId: username ? (await db.user.findUnique({ where: { username } }))?.id : null,
      purpose: 'verify',
    },
  })

  return options
}

export async function verifyAuthentication(
  response: AuthenticationResponseJSON,
  expectedUsername?: string,
) {
  // Find credential by id
  const credentialId = response.id
  const credential = await db.credential.findUnique({
    where: { credentialId },
    include: { user: true },
  })
  if (!credential || !credential.user.active) {
    throw new Error('Credencial biométrica no registrada o usuario inactivo')
  }
  if (expectedUsername && credential.user.username !== expectedUsername) {
    throw new Error('La huella no corresponde al usuario indicado')
  }

  // Find matching pending challenge
  const pending = await db.pendingChallenge.findFirst({
    where: {
      userId: credential.userId,
      purpose: 'verify',
    },
    orderBy: { createdAt: 'desc' },
  })
  if (!pending) {
    throw new Error('No hay desafño pendiente de verificación')
  }

  let verification
  try {
    verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: pending.challenge,
      expectedOrigin: allOrigins,
      expectedRPID: rpID,
      credential: {
        id: credential.credentialId,
        publicKey: Buffer.from(credential.publicKey, 'base64url'),
        counter: credential.counter,
      },
      requireUserVerification: false,
    })
  } finally {
    await db.pendingChallenge.delete({ where: { id: pending.id } })
  }

  if (!verification.verified) {
    throw new Error('Huella no reconocida')
  }

  // Update counter
  await db.credential.update({
    where: { id: credential.id },
    data: { counter: verification.authenticationInfo.newCounter },
  })

  return {
    verified: true,
    userId: credential.userId,
    username: credential.user.username,
    role: credential.user.role,
    displayName: credential.user.displayName,
  }
}

export async function listUserCredentials(userId: string) {
  return db.credential.findMany({
    where: { userId },
    select: {
      id: true,
      deviceType: true,
      createdAt: true,
      credentialId: true,
    },
    orderBy: { createdAt: 'desc' },
  })
}

export async function deleteCredential(userId: string, credentialId: string) {
  const cred = await db.credential.findUnique({ where: { credentialId } })
  if (!cred || cred.userId !== userId) {
    throw new Error('Credencial no encontrada')
  }
  await db.credential.delete({ where: { id: cred.id } })
  return { deleted: true }
}
