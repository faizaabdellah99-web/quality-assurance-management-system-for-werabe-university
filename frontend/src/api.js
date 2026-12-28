const BASE = '/api/v1';
export const token = {
  get: () => { try { return sessionStorage.getItem('qams_token'); } catch { return null; } },
  set: (t) => { try { t ? sessionStorage.setItem('qams_token', t) : sessionStorage.removeItem('qams_token'); } catch { /* storage unavailable */ } },
};

async function request(method, path, body) {
  const form = body instanceof FormData;
  const res = await fetch(BASE + path, {
    method,
    headers: { ...(token.get() && { Authorization: `Bearer ${token.get()}` }), ...(body && !form && { 'Content-Type': 'application/json' }) },
    body: form ? body : body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (data?.code === 'MFA_REQUIRED') throw new Error(data.message);
  if (!res.ok) {
    if (res.status === 401 && !['/auth/login', '/auth/reset'].includes(path)) { token.set(null); window.location.assign('/'); }
    throw new Error(data?.message || 'The server is not reachable');
  }
  return data;
}

export const api = {
  get: (p) => request('GET', p),
  post: (p, b) => request('POST', p, b ?? {}),
  put: (p, b) => request('PUT', p, b),
  patch: (p, b) => request('PATCH', p, b),
  del: (p) => request('DELETE', p),
  upload: (p, file) => { const f = new FormData(); f.append('file', file); return request('POST', p, f); },
  async download(path, fallback) {
    const res = await fetch(BASE + path, { headers: { Authorization: `Bearer ${token.get()}` } });
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.message || 'Download failed');
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: fallback });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
export const qs = (o) => { const p = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '' && v != null && v !== false)).toString(); return p ? `?${p}` : ''; };
