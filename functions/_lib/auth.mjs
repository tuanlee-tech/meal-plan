import { generateId, generateSessionToken, sha256Hex } from './crypto.mjs';
import { buildSessionCookie, parseCookies } from './http.mjs';

export const SESSION_COOKIE_NAME = 'mp_session';
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
const SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(raw) {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

export function isValidEmail(email) {
  return email.length > 3 && email.length <= 254 && EMAIL_RE.test(email);
}

export function resolveDisplayName(rawName, email) {
  const trimmed = typeof rawName === 'string' ? rawName.trim() : '';
  if (trimmed) return trimmed.slice(0, 60);
  const local = email.split('@')[0] || 'Thành viên';
  return local.slice(0, 60);
}

export async function createSession(db, userId) {
  const id = generateId('ses');
  const token = generateSessionToken();
  const tokenHash = await sha256Hex(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();

  await db
    .prepare(
      'INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)'
    )
    .bind(id, userId, tokenHash, expiresAt, now.toISOString())
    .run();

  return { id, token, expiresAt };
}

export function makeSetSessionCookieHeader(token, request) {
  return buildSessionCookie(SESSION_COOKIE_NAME, token, request, SESSION_TTL_SECONDS);
}

export function makeClearSessionCookieHeader(request) {
  return buildSessionCookie(SESSION_COOKIE_NAME, '', request, 0);
}

export async function getAuthenticatedUser(db, request) {
  const cookies = parseCookies(request);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;

  const tokenHash = await sha256Hex(rawToken);
  const row = await db
    .prepare(
      `SELECT u.id, u.email, u.display_name, u.created_at, s.id AS session_id, s.expires_at
       FROM sessions s
       INNER JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .bind(tokenHash)
    .first();

  if (!row) return null;

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await db.prepare('DELETE FROM sessions WHERE id = ?').bind(row.session_id).run();
    return null;
  }

  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    createdAt: row.created_at
  };
}

export async function deleteSession(db, request) {
  const cookies = parseCookies(request);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return;
  const tokenHash = await sha256Hex(rawToken);
  await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
}
