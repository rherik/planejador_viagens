import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Single allowlist: only public editorial pages, never user itineraries or API results.
export const INDEXABLE_PATHS = ['/', '/guia-planejamento'];
export function seoConfig(env, command, mode) {
  let origin = '';
  try {
    const url = new URL((env.VITE_PUBLIC_SITE_URL ?? '').trim());
    if (url.protocol === 'https:' && !url.username && !url.password && !url.port &&
        url.pathname === '/' && !url.search && !url.hash && url.hostname.includes('.') && /^[a-z0-9.-]+$/i.test(url.hostname) &&
        !/^\d+(?:\.\d+){3}$/.test(url.hostname) && !/\.(localhost|local|test|invalid|example)$/.test(url.hostname)) origin = url.origin;
  } catch { /* No canonical until configured. */ }
  const indexable = Boolean(origin && env.VITE_SEO_INDEXABLE === 'true' && command === 'build' && mode === 'production' && (!env.VERCEL_ENV || env.VERCEL_ENV === 'production'));
  return { origin, indexable };
}
export function seoFiles(config) {
  const robots = 'User-agent: *\nAllow: /\nDisallow: /_server/\nDisallow: /api/\n' +
    (config.indexable ? `Sitemap: ${config.origin}/sitemap.xml\n` : '');
  // Empty, valid sitemap on previews: the meta robots tag remains crawlable.
  const urls = config.indexable ? INDEXABLE_PATHS.map(path => `  <url><loc>${config.origin}${path}</loc></url>`).join('\n') : '';
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return { 'robots.txt': robots, 'sitemap.xml': sitemap };
}
export function writeSeoFiles(root, config) {
  const dir = join(root, 'public');
  mkdirSync(dir, { recursive: true });
  for (const [name, content] of Object.entries(seoFiles(config))) {
    const file = join(dir, name);
    let old;
    try { old = readFileSync(file, 'utf8'); } catch { /* First build. */ }
    if (old !== content) writeFileSync(file, content, 'utf8');
  }
}
