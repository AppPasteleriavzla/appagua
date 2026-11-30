# Aqua Vita · Sistema de Acceso por Roles

Sistema web para Aqua Vita (distribución de agua) con autenticación por roles, huella digital (WebAuthn) y trazabilidad completa de movimientos de administración.

## Stack

- **Next.js 16** (App Router) + TypeScript 5
- **Tailwind CSS 4** + shadcn/ui (componentes)
- **Prisma ORM** + SQLite (autenticación local, huellas, log de auditoría)
- **Supabase** (datos del negocio: solicitudes, producción, auditoría server-side)
- **WebAuthn** (@simplewebauthn) para huella digital
- **iron-session** para cookies de sesión firmadas
- **bcryptjs** para hash de contraseñas

## Roles

Solo 2 accesos:

1. **Propietario** — acceso total:
   - Configuración (cambia contraseñas del admin y propias)
   - Mi huella (registra/elimina huellas WebAuthn)
   - **Movimientos** (timeline cronológico + editar solicitudes y producción con motivo)
   - Solicitudes (aprueba/rechaza)
   - Producción (reporte + imprimir comprobantes)
   - Ingresa con contraseña **o huella**

2. **Administrador** — operativo:
   - Solicitudes de recarga (aprueba/rechaza)
   - Producción · comprobantes (reporte + imprimir)
   - Ingresa con contraseña **o huella**

## Credenciales por defecto

| Usuario        | Contraseña | Rol          |
|----------------|------------|--------------|
| `propietario`  | `admin123` | Propietario  |
| `admin`        | `admin123` | Administrador |

> El propietario puede cambiar ambas contraseñas desde la pestaña "Configuración".

## Instalación

```bash
# 1. Instalar dependencias
bun install

# 2. Crear la base de datos local (SQLite)
bun run db:push

# 3. Configurar variables de entorno
#    Editar .env con tus credenciales de Supabase y el dominio final

# 4. Iniciar el servidor de desarrollo
bun run dev
```

Abrir `http://localhost:3000`.

## Variables de entorno (.env)

```env
DATABASE_URL=file:./db/custom.db

# Supabase (backend existente Aqua Vita)
NEXT_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...tu-anon-key...

# Cookie de sesión (mínimo 32 caracteres)
SESSION_SECRET=tu-clave-secreta-muy-larga-y-segura-32chars

# WebAuthn — actualizar al dominio final en producción
WEBAUTHN_RP_ID=localhost
WEBAUTHN_ORIGIN=http://localhost:3000
```

> Para producción, cambiar `WEBAUTHN_RP_ID` y `WEBAUTHN_ORIGIN` al dominio real (ej. `tu-dominio.com` y `https://tu-dominio.com`). WebAuthn requiere HTTPS en producción.

## Script SQL para Supabase (RECOMENDADO)

El archivo `download/supabase_auditoria.sql` crea 3 funciones RPC seguras:

- `rpc_resolver_solicitud` — aprueba/rechaza solicitudes
- `rpc_editar_solicitud` — edita una solicitud resuelta (con motivo)
- `rpc_editar_movimiento_produccion` — edita movimientos de producción (recalcula stock)

Todas registran los cambios automáticamente en la tabla `auditoria` de Supabase (server-side, a prueba de manipulación).

**Cómo aplicarlo:**
1. Supabase Dashboard → SQL Editor → New Query
2. Pegar el contenido de `download/supabase_auditoria.sql`
3. Click **Run**

> Si NO ejecutas el script, la app funciona igual (usa UPDATE directo + log local), pero sin las garantías de seguridad y trazabilidad server-side.

## Estructura del proyecto

```
src/
├── app/
│   ├── api/
│   │   ├── auth/                  # login, logout, me, set-password, fingerprint/*
│   │   ├── admin/
│   │   │   ├── movimientos/       # timeline combinado (audit + solicitudes + producción)
│   │   │   ├── solicitudes/[id]/  # editar solicitud resuelta
│   │   │   └── produccion/[id]/   # editar movimiento de producción
│   │   ├── solicitudes/           # GET + PATCH (aprobar/rechazar)
│   │   └── produccion/reporte/    # reporte de producción
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx                   # SPA: login → dashboard según rol
├── components/aqua-vita/
│   ├── LoginScreen.tsx            # selector de rol + contraseña + huella
│   ├── Topbar.tsx
│   ├── AdminDashboard.tsx         # tabs: Solicitudes + Producción
│   ├── PropietarioDashboard.tsx   # tabs: Configuración + Mi huella + Movimientos + Solicitudes + Producción
│   ├── SolicitudesView.tsx
│   ├── ProduccionView.tsx
│   └── MovimientosView.tsx        # timeline + edición con motivo
├── hooks/
│   ├── use-auth.ts
│   └── use-fingerprint.ts
└── lib/
    ├── db.ts                      # Prisma client
    ├── supabase.ts                # Supabase client
    ├── session.ts                 # iron-session
    ├── auth.ts                    # bcrypt, seed, ROLES
    ├── webauthn.ts                # WebAuthn helpers
    └── audit.ts                   # logAction() + listAuditEntries()
prisma/
└── schema.prisma                  # User, Credential, Setting, PendingChallenge, AuditLog
```

## Modelo de datos

### Local (SQLite/Prisma)

- **User**: id, role, username, displayName, passwordHash, active
- **Credential**: WebAuthn credentials (huellas registradas)
- **Setting**: configuración general
- **PendingChallenge**: desafíos WebAuthn en curso
- **AuditLog**: log de auditoría local (login, password changes, ediciones)

### Supabase (existente)

- `solicitudes_producto` + `solicitud_producto_items` — solicitudes de recarga
- `movimientos_producto` — movimientos de producción (tipo='produccion')
- `inventario_fabrica` — stock de botellones
- `v_solicitudes_producto` — vista con joins
- `auditoria` — tabla de auditoría server-side (usada por las RPC)

## Trazabilidad

Toda acción queda registrada:

| Acción                          | Dónde se loguea                          |
|---------------------------------|------------------------------------------|
| Login (password o huella)       | AuditLog local                           |
| Logout                           | AuditLog local                           |
| Cambio de contraseña            | AuditLog local                           |
| Registrar/eliminar huella       | AuditLog local                           |
| Aprobar/rechazar solicitud      | AuditLog local + tabla auditoria Supabase (si RPC) |
| Editar solicitud                | AuditLog local + tabla auditoria Supabase (si RPC) |
| Editar movimiento producción    | AuditLog local + tabla auditoria Supabase (si RPC) |

El propietario ve todo en la pestaña **"Movimientos"** con filtro "Hechos por admin" para revisar específicamente lo que hizo el administrador.

## Producción

```bash
bun run build
bun run start
```

Asegurar antes de desplegar:
- Cambiar `SESSION_SECRET` por una clave única y larga
- Cambiar `WEBAUTHN_RP_ID` y `WEBAUTHN_ORIGIN` al dominio final
- Cambiar las contraseñas por defecto (`admin123`) desde la sesión del propietario
- Ejecutar el script `supabase_auditoria.sql` en Supabase
- Configurar HTTPS en el dominio (requerido por WebAuthn)
