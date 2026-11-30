'use client'

import { startRegistration, startAuthentication } from '@simplewebauthn/browser'
import { useCallback, useState } from 'react'

interface UseFingerprintResult {
  registering: boolean
  verifying: boolean
  error: string | null
  register: (opts?: { username?: string }) => Promise<boolean>
  verify: (opts?: { username?: string }) => Promise<boolean>
  clearError: () => void
}

export function useFingerprint(onVerified?: (info: { username?: string }) => void): UseFingerprintResult {
  const [registering, setRegistering] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const register = useCallback(async () => {
    setRegistering(true)
    setError(null)
    try {
      const startRes = await fetch('/api/auth/fingerprint/register/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const startData = await startRes.json()
      if (!startRes.ok) {
        throw new Error(startData.error || 'No se pudo iniciar el registro')
      }

      const attResp = await startRegistration({ optionsJSON: startData })

      const finishRes = await fetch('/api/auth/fingerprint/register/finish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ response: attResp }),
      })
      const finishData = await finishRes.json()
      if (!finishRes.ok) {
        throw new Error(finishData.error || 'No se pudo verificar el registro')
      }
      return true
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Error al registrar huella'
      // Friendly error mapping
      if (/cancel|abort|NotAllowedError/i.test(msg)) {
        setError('Registro cancelado o no permitido por el dispositivo.')
      } else {
        setError(msg)
      }
      return false
    } finally {
      setRegistering(false)
    }
  }, [])

  const verify = useCallback(
    async (opts?: { username?: string }) => {
      setVerifying(true)
      setError(null)
      try {
        const startRes = await fetch('/api/auth/fingerprint/verify/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: opts?.username }),
        })
        const startData = await startRes.json()
        if (!startRes.ok) {
          throw new Error(startData.error || 'No se pudo iniciar la verificación')
        }

        const assResp = await startAuthentication({ optionsJSON: startData })

        const finishRes = await fetch('/api/auth/fingerprint/verify/finish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ response: assResp, username: opts?.username }),
        })
        const finishData = await finishRes.json()
        if (!finishRes.ok) {
          throw new Error(finishData.error || 'Huella no reconocida')
        }
        if (onVerified) onVerified({ username: finishData.user?.username })
        return true
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Error al verificar huella'
        if (/cancel|abort|NotAllowedError/i.test(msg)) {
          setError('Verificación cancelada. Confirma el acceso biométrico en tu dispositivo.')
        } else {
          setError(msg)
        }
        return false
      } finally {
        setVerifying(false)
      }
    },
    [onVerified],
  )

  const clearError = useCallback(() => setError(null), [])

  return { registering, verifying, error, register, verify, clearError }
}
