/**
 * Central HTTP client for Phase 2 backend (/api/v1).
 * Uses HttpOnly cookie sessions (`credentials: 'include'`) and double-submit CSRF header
 * (`X-CSRF-Token` read from `hms_csrf` cookie). Never stores auth tokens in localStorage.
 */

// Demo mock mode is disabled in standard production (Vercel/Render), enabled only in local dev or static GitHub Pages showcase
export const USE_MOCKS =
  import.meta.env.VITE_GITHUB_DEMO === 'true' ||
  (!import.meta.env.PROD && import.meta.env.VITE_USE_MOCKS !== 'false');

// In production (Vercel), default to same-origin '/api/v1' rewritten to Render via vercel.json
export const API_BASE = (
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.PROD ? '/api/v1' : 'http://localhost:5000/api/v1')
).replace(/\/+$/, '');

function readCookie(name) {
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return match ? decodeURIComponent(match[2]) : null;
}

export async function apiRequest(path, { method = 'GET', body, headers = {} } = {}) {
  const reqHeaders = { ...headers };
  let payload = body;

  if (body && !(body instanceof FormData)) {
    reqHeaders['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase())) {
    const csrf = readCookie('hms_csrf');
    if (csrf) reqHeaders['X-CSRF-Token'] = csrf;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    credentials: 'include',
    headers: reqHeaders,
    body: payload,
  });

  if (res.status === 204) return null;

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const msg = data?.error?.message || 'Request failed.';
    throw new Error(msg);
  }

  return data;
}
