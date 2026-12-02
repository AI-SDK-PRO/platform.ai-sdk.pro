import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assetType, deployOpenNext } from './assets.js';
import { b64 } from './shared.js';

test('OpenNext asset types preserve safe arbitrary static files', () => {
  assert.equal(assetType('_next/static/chunk.js'), 'text/javascript');
  assert.equal(assetType('public/data.bin'), undefined);
  assert.equal(assetType('public/data.bin', true), 'application/octet-stream');
  assert.equal(assetType('../escape.js', true), undefined);
});

test('OpenNext upload sends the Worker module, assets manifest, and bindings', async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, init) => {
    requests.push({ url: String(url), init });
    if (requests.length === 1) {
      const manifest = JSON.parse(init.body).manifest;
      return Response.json({ success: true, result: { jwt: 'asset-jwt', buckets: [Object.values(manifest).map(({ hash }) => hash)] } });
    }
    if (requests.length === 2) return Response.json({ success: true, result: { jwt: 'asset-uploaded' } });
    return Response.json({ success: true, result: { id: 'worker-id' } });
  };
  try {
    await deployOpenNext({
      CLOUDFLARE_ACCOUNT_ID: 'account',
      DISPATCH_NAMESPACE: 'customers',
      CLOUDFLARE_DEPLOY_TOKEN: 'test-token',
    }, 'site-deployment', {
      kind: 'opennext',
      main_module: 'worker.js',
      modules: { 'worker.js': b64(new TextEncoder().encode('export default {};')) },
      assets: { '_next/static/chunk.js': b64(new TextEncoder().encode('console.log(1)')) },
    }, [{ name: 'API_KEY', type: 'secret_text', text: 'test-secret' }]);
    assert.equal(requests.length, 3);
    assert.match(requests[0].url, /assets-upload-session$/);
    assert.equal(requests[0].init.method, 'POST');
    const uploadedAssets = requests[1].init.body;
    const digest = [...uploadedAssets.keys()][0];
    assert.match(await uploadedAssets.get(digest).text(), /^[A-Za-z0-9+/]+=*$/);
    const form = requests[2].init.body;
    const metadata = JSON.parse(await form.get('metadata').text());
    assert.equal(metadata.main_module, 'worker.js');
    assert.deepEqual(metadata.compatibility_flags, ['nodejs_compat']);
    assert.deepEqual(metadata.bindings.map(({ name }) => name), ['API_KEY', 'ASSETS']);
    assert.equal((await form.get('worker.js').text()), 'export default {};');
    assert.equal(form.get('_next/static/chunk.js').type, 'text/javascript');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
