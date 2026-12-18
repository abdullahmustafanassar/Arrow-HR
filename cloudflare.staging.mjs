import production, { HrPilotStore } from './cloudflare.mjs';
import { createHash, timingSafeEqual } from 'node:crypto';

export { HrPilotStore };
const origin = 'https://arrow-hr-dropzone-stage.arrow-solutions-eg.workers.dev';
const productionOrigin = 'https://hr.arrowsolutions-eg.com';
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};
const fail = (status = 404) => new Response('Not found.', {status, headers});

function permitted(key, env, now = Date.now()) {
  if (!/^[a-f0-9]{64}$/.test(env.HR_STAGE_ACCESS_SHA256 || '') ||
      !/^[a-f0-9]{64}$/.test(key || '') ||
      !Number.isFinite(Date.parse(env.HR_STAGE_ACCESS_UNTIL)) ||
      now >= Date.parse(env.HR_STAGE_ACCESS_UNTIL)) return false;
  return timingSafeEqual(createHash('sha256').update(key).digest(), Buffer.from(env.HR_STAGE_ACCESS_SHA256,'hex'));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.origin !== origin || !env.HR_PILOT || !env.HR_DOCUMENTS_PRIVATE ||
        env.HR_DOCUMENTS_LIVE !== '1' || env.HR_DOCUMENTS_FIXTURE === '1' ||
        env.HR_DEMO_RESEND_KEY || env.HR_DEMO_REVIEW_TOKEN ||
        !permitted(request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1], env)) return fail();
    // Never expose marketing delivery endpoints or untested staging-only routes.
    if (url.pathname.startsWith('/api/demo') || url.pathname === '/demo-inbox.html') return fail();
    const forwarded = new Headers(request.headers);
    forwarded.delete('Authorization');
    const incomingOrigin = request.headers.get('Origin');
    if (!['GET','HEAD'].includes(request.method) && incomingOrigin !== origin) return fail(403);
    if (incomingOrigin === origin) forwarded.set('Origin', productionOrigin);
    forwarded.delete('Referer');
    // Adapt just the validated same-origin request to the app's canonical-origin guard.
    // This is in-process dispatch, not a fetch to production; bindings are staging only.
    const target = new URL(request.url);
    target.host = new URL(productionOrigin).host;
    const result = await production.fetch(new Request(new Request(target, request), {headers:forwarded}), env);
    const response = new Response(result.body, result);
    for (const [key,value] of Object.entries(headers)) response.headers.set(key,value);
    return response;
  }
};
