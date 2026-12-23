const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
require('../auth/tests/setupEnv');
const site = 'https://tiencong1103.github.io';
process.env.CORS_ORIGINS = site;
process.env.MYSQL_TLS_REQUIRED = 'true';
const tls = require('../src/mysql-tls');

test('hosted MySQL requires CA and verifies server identity in all pools', () => {
  delete process.env.MYSQL_CA_CERT;
  assert.throws(tls, /MYSQL_CA_CERT/);
  process.env.MYSQL_CA_CERT = 'first\\nsecond';
  for (const ssl of [
    require('../auth/src/db/mysql').getPool().pool.config.connectionConfig.ssl,
    require('../catalog/src/config/db').pool.pool.config.connectionConfig.ssl,
    require('../operations/src/config/database').sequelize.options.dialectOptions.ssl,
  ]) {
    assert.equal(ssl.ca, 'first\nsecond');
    assert.equal(ssl.rejectUnauthorized, true);
    assert.equal(ssl.verifyIdentity, true);
  }
});

test('Pages configuration requires ready API and working login preflight', async t => {
  const { pagesConfig } = await import('../../scripts/connect-pages.mjs');
  const origin = 'https://api.example.org';
  process.env.MYSQL_CA_CERT = 'test-ca';
  const app = require('../src/app').createApp();
  let ready = false;
  t.mock.method(global, 'fetch', async (url, options) => {
    if (url === origin + '/api/health') {
      return Response.json({ success: ready, status: ready ? 'ready' : 'not_ready' },
        { headers: { 'access-control-allow-origin': site } });
    }
    const res = await request(app).options(new URL(url).pathname).set(options.headers);
    return new Response(null, { status: res.status, headers: res.headers });
  });
  await assert.rejects(pagesConfig('http://api.example.org'), /HTTPS/);
  await assert.rejects(pagesConfig(origin), /not ready/);
  ready = true;
  assert.ok((await pagesConfig(origin)).includes(JSON.stringify(origin)));
});
