export function jsonResponse(payload, options = {}) {
  const status = options.status ?? 200;
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json; charset=utf-8');
  }
  if (!headers.has('Cache-Control')) {
    headers.set('Cache-Control', 'no-store');
  }
  return new Response(JSON.stringify(payload), { status, headers });
}

export function errorResponse(status, code, message, extra = {}) {
  return jsonResponse({ error: message, code, ...extra }, { status });
}

export async function parseJsonBody(request, maxBytes = 256 * 1024) {
  const raw = await request.text();
  if (!raw) {
    return { ok: true, data: {} };
  }
  if (raw.length > maxBytes) {
    return { ok: false, error: 'Payload quá lớn.', status: 413, code: 'PAYLOAD_TOO_LARGE' };
  }
  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { ok: false, error: 'Dữ liệu JSON phải là một object.', status: 400, code: 'INVALID_JSON' };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, error: 'Dữ liệu JSON không hợp lệ.', status: 400, code: 'INVALID_JSON' };
  }
}

export function verifySameOrigin(request) {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }
  const originHeader = request.headers.get('Origin');
  if (!originHeader) {
    return true;
  }
  try {
    const reqOrigin = new URL(request.url).origin;
    return new URL(originHeader).origin === reqOrigin;
  } catch {
    return false;
  }
}

export function parseCookies(request) {
  const header = request.headers.get('Cookie');
  const cookies = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      cookies[key] = decodeURIComponent(val);
    }
  }
  return cookies;
}

export function buildSessionCookie(name, token, request, maxAgeSeconds) {
  const parts = [
    `${name}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`
  ];
  try {
    if (new URL(request.url).protocol === 'https:') {
      parts.push('Secure');
    }
  } catch {}
  return parts.join('; ');
}
