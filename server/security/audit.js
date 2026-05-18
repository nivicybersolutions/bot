/**
 * Immutable audit trail for sensitive admin and auth actions.
 */

export async function writeAuditLog(supabaseAdmin, {
  userId = null,
  action,
  details = {},
  actorId = null,
}) {
  try {
    await supabaseAdmin.from('audit_logs').insert({
      user_id: userId,
      action,
      details: typeof details === 'object' ? details : { message: String(details) },
      actor_id: actorId,
    });
  } catch (e) {
    console.warn('[AUDIT] insert failed:', e?.message || e);
  }
}
