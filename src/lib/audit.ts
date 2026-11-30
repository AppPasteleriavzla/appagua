import { db } from './db'

export interface AuditContext {
  userId?: string
  userName: string
  userRole?: string
}

export interface LogActionParams {
  ctx: AuditContext
  action: string
  targetType: string
  targetId?: string | null
  before?: any | null
  after?: any | null
  reason?: string | null
}

/**
 * Persist an audit entry describing what changed, who did it, and when.
 * Always returns silently — auditing must never break the parent flow.
 */
export async function logAction(params: LogActionParams): Promise<void> {
  try {
    await db.auditLog.create({
      data: {
        userId: params.ctx.userId || null,
        userName: params.ctx.userName,
        userRole: params.ctx.userRole || null,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId || null,
        before: params.before ? JSON.stringify(params.before) : null,
        after: params.after ? JSON.stringify(params.after) : null,
        reason: params.reason || null,
      },
    })
  } catch (e) {
    console.error('[audit] Failed to log action', params.action, e)
  }
}

/**
 * Fetch a paginated, filtered list of audit entries (most recent first).
 */
export async function listAuditEntries(opts?: {
  userId?: string
  targetType?: string
  limit?: number
}) {
  const limit = Math.min(Math.max(opts?.limit ?? 100, 1), 500)
  const where: any = {}
  if (opts?.userId) where.userId = opts.userId
  if (opts?.targetType) where.targetType = opts.targetType

  const entries = await db.auditLog.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: limit,
  })

  return entries.map((e) => ({
    id: e.id,
    userId: e.userId,
    userName: e.userName,
    userRole: e.userRole,
    action: e.action,
    targetType: e.targetType,
    targetId: e.targetId,
    before: e.before ? safeParse(e.before) : null,
    after: e.after ? safeParse(e.after) : null,
    reason: e.reason,
    createdAt: e.createdAt,
  }))
}

function safeParse(s: string) {
  try {
    return JSON.parse(s)
  } catch {
    return s
  }
}
