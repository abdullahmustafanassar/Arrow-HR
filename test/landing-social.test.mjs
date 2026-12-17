import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';

const expected = [
  'https://www.facebook.com/arrowbsolutions/',
  'https://www.instagram.com/arrowbsolutions/',
  'https://www.linkedin.com/company/arrowbsolutions/',
  'https://www.tiktok.com/@arrowbsolutions',
  'https://x.com/arrowbsolutions',
];

test('both public landing pages have five accessible Arrow Solutions social icons', () => {
  for (const page of ['index', 'ar']) {
    const html = readFileSync(new URL(`../public/${page}.html`, import.meta.url), 'utf8');
    const social = html.match(/<nav class="foot-social" aria-label="[^"]+">([\s\S]+?)<\/nav>/)?.[1];
    assert.ok(social, page);
    assert.deepEqual([...social.matchAll(/href="([^"]+)"/g)].map((m) => m[1]), expected, page);
    assert.equal([...social.matchAll(/aria-label="[^"]+" target="_blank" rel="noopener noreferrer"><svg[^>]* aria-hidden="true"/g)].length, 5, page);
  }
});
