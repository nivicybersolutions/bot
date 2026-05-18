/**
 * Authentication middleware — identity is ALWAYS derived from verified JWT via Supabase.
 * Never read userId, email, or role from request body for authorization decisions.
 *
 * supabase.auth.getUser(token) validates signature, expiry, and issuer server-side.
 */

import { ApiError, AUTH_GENERIC_FAILURE } from './errors.js';

/**
 * @param {import('@supabase/supabase-js').SupabaseClient} supabaseAdmin
 */
export function createAuthMiddleware(supabaseAdmin) {
  async function verifyBearerToken(req) {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      throw new ApiError(401, 'Unauthorized', 'MISSING_TOKEN');
    }
    const token = authHeader.slice(7).trim();
    if (!token) throw new ApiError(401, 'Unauthorized', 'MISSING_TOKEN');

    const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !user) {
      throw new ApiError(401, AUTH_GENERIC_FAILURE, 'INVALID_TOKEN', error?.message);
    }
    return { user, token };
  }

  /** Attach req.authUser from JWT only. */
  function requireAuth() {
    return async (req, res, next) => {
      try {
        const { user, token } = await verifyBearerToken(req);
        req.authUser = user;
        req.authToken = token;
        next();
      } catch (e) {
        if (e instanceof ApiError) {
          return res.status(e.status).json({ error: e.publicMessage, code: e.code });
        }
        return res.status(401).json({ error: AUTH_GENERIC_FAILURE });
      }
    };
  }

  /** Block API use until email OTP / MFA handshake is complete (server-enforced). */
  function requireMfaComplete() {
    return async (req, res, next) => {
      try {
        if (!req.authUser) {
          const { user, token } = await verifyBearerToken(req);
          req.authUser = user;
          req.authToken = token;
        }
        const { data: profile, error } = await supabaseAdmin
          .from('profiles')
          .select('pending_mfa, status, is_admin, level, role')
          .eq('id', req.authUser.id)
          .maybeSingle();

        if (error || !profile) {
          throw new ApiError(403, 'Forbidden', 'PROFILE_UNAVAILABLE', error?.message);
        }
        if (profile.pending_mfa === true) {
          throw new ApiError(403, 'Complete verification before continuing.', 'MFA_PENDING');
        }
        if (profile.status !== 'active') {
          throw new ApiError(403, 'Account is not active.', 'ACCOUNT_INACTIVE');
        }
        req.authProfile = profile;
        next();
      } catch (e) {
        if (e instanceof ApiError) {
          return res.status(e.status).json({ error: e.publicMessage, code: e.code });
        }
        return res.status(403).json({ error: 'Forbidden' });
      }
    };
  }

  async function getAdminFromAuthHeader(req) {
    try {
      const { user } = await verifyBearerToken(req);
      const { data: adminRow } = await supabaseAdmin
        .from('admins')
        .select('id, full_name')
        .eq('id', user.id)
        .maybeSingle();
      if (adminRow?.id) return { ...adminRow, authUserId: user.id };

      const { data: profileRow } = await supabaseAdmin
        .from('profiles')
        .select('id, full_name, is_admin')
        .eq('id', user.id)
        .maybeSingle();
      if (profileRow?.is_admin) {
        return { id: profileRow.id, full_name: profileRow.full_name, authUserId: user.id };
      }
    } catch {
      return null;
    }
    return null;
  }

  function requireAdmin() {
    return async (req, res, next) => {
      const admin = await getAdminFromAuthHeader(req);
      if (!admin) {
        return res.status(403).json({ error: 'Forbidden', code: 'ADMIN_REQUIRED' });
      }
      req.adminCaller = admin;
      req.authUser = { id: admin.authUserId };
      next();
    };
  }

  /** Reject body userId unless it matches JWT subject (IDOR prevention). */
  function assertBodyUserIdMatchesToken(paramName = 'userId') {
    return (req, res, next) => {
      const requested = req.body?.[paramName];
      if (requested && req.authUser && requested !== req.authUser.id) {
        return res.status(403).json({ error: 'Forbidden', code: 'USER_ID_MISMATCH' });
      }
      next();
    };
  }

  return {
    verifyBearerToken,
    requireAuth,
    requireMfaComplete,
    requireAdmin,
    getAdminFromAuthHeader,
    assertBodyUserIdMatchesToken,
  };
}
