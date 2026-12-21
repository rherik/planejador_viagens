import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { seoConfig, seoFiles, writeSeoFiles } from './seo-config.mjs';
const env = { VITE_PUBLIC_SITE_URL: 'https://rota.example.org/', VITE_SEO_INDEXABLE: 'true' };
test('only explicitly enabled production build with valid HTTPS origin is indexable', () => {
  assert.deepEqual(seoConfig(env, 'build', 'production'), {origin:'https://rota.example.org', indexable:true});
  for (const [e,c,m] of [[{},'build','production'],[env,'serve','development'],[env,'build','development'],[{...env,VERCEL_ENV:'preview'},'build','production'],[{...env,VITE_SEO_INDEXABLE:'false'},'build','production']]) assert.equal(seoConfig(e,c,m).indexable,false);
});
test('rejects non-origin and unsafe canonical values', () => {
  for (const value of ['http://site.com','https://site.com/path','https://a@site.com','https://site.com?a=1','https://site.com#x','https://127.0.0.1','https://localhost','https://site.com:444']) assert.equal(seoConfig({...env,VITE_PUBLIC_SITE_URL:value},'build','production').indexable,false,value);
});
test('sitemap only lists editorial pages and never advertises preview', () => {
  const files=seoFiles(seoConfig(env,'build','production'));
  assert.match(files['robots.txt'], /Sitemap: https:\/\/rota\.example\.org\/sitemap\.xml/);
  assert.equal((files['sitemap.xml'].match(/<loc>/g)||[]).length,2);
  assert.match(files['sitemap.xml'], /\/guia-planejamento<\/loc>/);
  assert.doesNotMatch(files['sitemap.xml'], /consultar-locais|api\//);
  const preview=seoFiles(seoConfig({...env,VERCEL_ENV:'preview'},'build','production'));
  assert.doesNotMatch(preview['robots.txt'], /Sitemap:/);
  assert.doesNotMatch(preview['sitemap.xml'], /<loc>/);
});
test('overwrites previous production sitemap on non-indexable build', () => {
  const root=mkdtempSync(join(tmpdir(),'rota-seo-'));
  try { writeSeoFiles(root,seoConfig(env,'build','production')); writeSeoFiles(root,seoConfig(env,'serve','development')); assert.doesNotMatch(readFileSync(join(root,'public/sitemap.xml'),'utf8'),/<loc>/); } finally { rmSync(root,{recursive:true,force:true}); }
});
