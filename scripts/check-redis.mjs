// Run with Node 22: node --env-file=.env.local scripts/check-redis.mjs
// Never prints secrets, provider response bodies or real quota keys.
import { randomUUID } from 'node:crypto';
import { LIMIT_SCRIPT } from '../src/lib/ai-availability.server.ts';
const url = process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN;
const key = `rota-livre:diagnostic:${randomUUID()}`;
async function command(...args) {
  const response = await fetch(url, {method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(args.map(String)),signal:AbortSignal.timeout(6000),redirect:'error'});
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = await response.json();
  if (data.error || !Object.hasOwn(data,'result')) throw new Error('Redis recusou o comando. Confira permissões e limites.');
  return data.result;
}
let stage = 'configuração';
try {
  const parsed = new URL(url || '');
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash || !token) throw new Error('Informe a URL REST HTTPS e o token padrão de escrita.');
  console.log('Configuração REST: presente.');
  if (!/^[a-f0-9]{64}$/i.test(process.env.AI_IP_HASH_SECRET || '')) console.warn('AI_IP_HASH_SECRET: gere um segredo de 32 bytes com openssl rand -hex 32.');
  stage='PING';
  if (await command('PING') !== 'PONG') throw new Error('PING inesperado');
  console.log('PING: OK');
  stage='SET/GET';
  if (await command('SET',key,'ok','EX',60) !== 'OK' || await command('GET',key) !== 'ok') throw new Error('Escrita/leitura inesperada');
  console.log('Escrita e leitura: OK');
  await command('DEL',key);
  stage='EVAL (quota isolada)';
  const now=Date.now();
  const results=[];
  for (let i=0;i<3;i++) results.push(await command('EVAL',LIMIT_SCRIPT,1,key,now,2,5,randomUUID()));
  if (results.join(',') !== '1,1,0') throw new Error('Resultado de quota inesperado');
  console.log('Lua e rate limiting: OK (1,1,0)');
  await command('DEL',key);
  console.log('Redis pronto para homologação da aplicação. Nenhuma chamada de IA foi feita.');
} catch(error) {
  const message = typeof error?.message==='string' && /^HTTP \d{3}$/.test(error.message) ? ` (${error.message})` : '';
  console.error(`Falha em ${stage}${message}. Confira URL, token de escrita, rede, plano e cota. Nenhuma credencial foi exibida.`);
  process.exitCode=1;
  if (stage!=='configuração' && stage!=='PING') await command('DEL',key).catch(()=>{});
}
