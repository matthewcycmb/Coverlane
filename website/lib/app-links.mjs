export function contentFallback(input) {
  try {
    if (typeof input !== 'string' || input.length > 4096 || /[\\\r\n]/.test(input)) return '/';
    const url = new URL(input, 'https://coverlane.app');
    if (url.protocol !== 'https:' || url.hostname !== 'coverlane.app' || url.username || url.password || url.port) return '/';
    if (!/^\/(artist\/[a-z\d._]{1,64}|playlist\/artist\/[a-z\d._]{1,64}|shared\/[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12})\/?$/i.test(url.pathname)) return '/';
    const clean = new URL(url.pathname, 'https://coverlane.app');
    for (const key of ['track', 'playlist', 'view']) {
      const value = url.searchParams.get(key);
      if (value && value.length <= 256 && !/[\u0000-\u001f\u007f]/.test(value) && url.searchParams.getAll(key).length === 1) clean.searchParams.set(key, value);
    }
    return clean.pathname + clean.search;
  } catch { return '/'; }
}

export function appLinkMetadata(pathname, search, config) {
  const path = contentFallback(`https://coverlane.app${pathname}${search || ''}`);
  if (path === '/') return '';
  const canonical = `https://coverlane.app${path}`;
  const native = `coverlane://${path}`;
  const id = config.appStoreUrl.match(/\/id(\d+)/)?.[1];
  if (!id) return '';
  const escape = value => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  return `<meta property="al:ios:url" content="${escape(native)}"><meta property="al:ios:app_store_id" content="${id}"><meta property="al:ios:app_name" content="Coverlane"><meta property="al:web:url" content="${escape(canonical)}"><meta property="al:web:should_fallback" content="true">${config.appStoreReleased ? `<meta name="apple-itunes-app" content="app-id=${id}, app-argument=${escape(canonical)}">` : ''}`;
}
