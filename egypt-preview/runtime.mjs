import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { createCore } from '../core.mjs';

// Never attach this entry point to a production Worker, default domain or public port.
export const reviewHost = 'egypt-pilot.hr.arrowsolutions-eg.com';
const reviewOrigin = 'https://' + reviewHost;
const internalOrigin = 'https://127.0.0.1';
const subjectPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const MIME = { html:'text/html; charset=utf-8', css:'text/css; charset=utf-8', js:'text/javascript; charset=utf-8', svg:'image/svg+xml', woff2:'font/woff2', ttf:'font/ttf' };
const API = new Set([
  '/api/session','/api/state','/api/login','/api/logout','/api/action','/api/employees',
  '/api/legal-entities','/api/legal-entity-access','/api/workflow-tasks','/api/workflow-assignees',
  '/api/attendance-register','/api/leave-register','/api/payroll-review','/api/access-audit','/api/users',
  ...['memberships','invitation','prove','accept','switch','unlink'].map(x => '/api/workspace-preview/'+x),
]);
export function fromEnvironment(env) {
  if (env.EGYPT_PREVIEW_HOST !== reviewHost) throw new Error('Configure the dedicated Egypt preview hostname.');
  const issuer = env.EGYPT_PREVIEW_ACCESS_ISSUER;
  const audience = env.EGYPT_PREVIEW_ACCESS_AUD;
  const reviewerSubjects = String(env.EGYPT_PREVIEW_REVIEWER_SUBS || '').split(',').map(x=>x.trim());
  validate({issuer,audience,reviewerSubjects});
  return {issuer,audience,reviewerSubjects};
}
function validate({ issuer, audience, reviewerSubjects }) {
  if (!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.cloudflareaccess\.com$/.test(issuer||'') ||
      !/^[a-f0-9]{64}$/.test(audience||'') ||
      !Array.isArray(reviewerSubjects) || reviewerSubjects.length < 1 || reviewerSubjects.length > 8 ||
      !reviewerSubjects.every(x => subjectPattern.test(x)) || new Set(reviewerSubjects).size !== reviewerSubjects.length)
    throw new Error('Missing or invalid Egypt preview Access settings.');
}
const reviewedURL = path => new URL('../public/'+path,import.meta.url);
function pathFile(path) {
  if (path === '/portal/' || path === '/portal/ar/') return 'portal.html';
  if (/^\/(?:arrow-hr\.svg|portal(?:-[a-z-]+)?\.(?:css|js)|assets\/(?:[a-z0-9-]+\/)*[a-z0-9_.-]+\.(?:svg|woff2|ttf))$/.test(path))
    return path.slice(1);
  return null;
}
function newReviewerStore() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys=ON');
  const transaction = fn => {
    db.exec('BEGIN IMMEDIATE');
    try { const result=fn(); db.exec('COMMIT'); return result; }
    catch (e) { db.exec('ROLLBACK'); throw e; }
  };
  const service = createCore({db,transaction,DEMO:true,switchFixture:true,originOverride:internalOrigin});
  return {db,service};
}
export function createPreviewServer(settings, testKeySet) {
  validate(settings);
  const { issuer, audience, reviewerSubjects } = settings;
  const subjects = new Set(reviewerSubjects);
  const keys = testKeySet ?? createRemoteJWKSet(new URL('/cdn-cgi/access/certs',issuer),{timeoutDuration:3000,cooldownDuration:30000});
  const stores = new Map();
  const reject = (res,status) => { res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'}); res.end(JSON.stringify({error:status===403?'Access denied.':'Not found.'})); };
  const server=createServer({headersTimeout:10000,requestTimeout:15000,maxHeaderSize:16384}, async (req,res) => {
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Referrer-Policy','same-origin');
    res.setHeader('Permissions-Policy','geolocation=(self), camera=(), microphone=()');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'");
    if (req.headers.host !== reviewHost || !req.url?.startsWith('/') || req.url.startsWith('//') || req.url.includes('\\'))
      return reject(res,404);
    const tokens = req.headersDistinct['cf-access-jwt-assertion'];
    if (tokens?.length !== 1 || tokens[0].length > 8192) return reject(res,403);
    let sub;
    try {
      const { payload } = await jwtVerify(tokens[0],keys,{issuer,audience,algorithms:['RS256'],requiredClaims:['iss','aud','exp','iat','nbf','sub'],maxTokenAge:'1h'});
      if (payload.type !== 'app' || !subjects.has(payload.sub) || typeof payload.email !== 'string' || !payload.email.includes('@'))
        return reject(res,403);
      sub = payload.sub;
    } catch { return reject(res,403); }
    const url = new URL(req.url,reviewOrigin);
    if (url.origin !== reviewOrigin) return reject(res,404);
    const path=url.pathname, method=req.method;
    if (method==='POST' && req.headers.origin !== reviewOrigin) return reject(res,403);
    if (API.has(path) && (method==='GET' || method==='POST')) {
      // Re-map origin only after host, access and external same-origin checks.
      req.headers.origin = method==='POST' ? internalOrigin : '';
      req.headers.cookie = String(req.headers.cookie||'').split(';').map(x=>x.trim()).filter(x=>/^(arrow_hr|arrow_device)=/.test(x)).join('; ');
      delete req.headers['cf-access-jwt-assertion'];
      try {
        if (!stores.has(sub)) stores.set(sub,newReviewerStore());
        return await stores.get(sub).service.api(req,res,path);
      } catch (error) {
        if (res.headersSent) return res.end();
        res.writeHead(error.status || 500,{'Content-Type':'application/json; charset=utf-8'});
        return res.end(JSON.stringify({error:error.status ? error.message : 'The synthetic preview is unavailable.'}));
      }
    }
    if (method !== 'GET' && method !== 'HEAD') return reject(res,404);
    if (['/','/ar/','/portal','/portal/ar'].includes(path)) {
      res.writeHead(308,{Location: (path==='/ar/' || path==='/portal/ar' ? '/portal/ar/' : '/portal/')+url.search});
      return res.end();
    }
    const file=pathFile(path);
    if (!file) return reject(res,404);
    try {
      let body=await readFile(reviewedURL(file));
      if (file==='portal.html') body=Buffer.from(body.toString('utf8').replace('<body>','<body><p role="note" class="preview-notice">Synthetic Egypt pilot. Use fictional records only. / نسخة تجريبية ببيانات وهمية فقط.</p>'));
      res.writeHead(200,{'Content-Type':MIME[file.split('.').pop()],'Content-Length':body.length});
      return res.end(method==='HEAD'?undefined:body);
    } catch { return reject(res,404); }
  });
  server.on('close', () => {
    for (const store of stores.values()) store.db.close();
    stores.clear();
  });
  return server;
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  const preview=createPreviewServer(fromEnvironment(process.env));
  preview.listen(3841,'127.0.0.1',()=>console.log('Dedicated synthetic preview origin ready on loopback.'));
}
