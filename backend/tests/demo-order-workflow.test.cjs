const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');

test('static order approval and health sharing in the redesigned interface', async () => {
  const values = new Map();
  const previous = global.localStorage;
  global.localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem(key, value) { values.set(key, String(value)); this[key] = String(value); },
  };
  try {
    const source = readFileSync(resolve(__dirname, '../../docs/messaging-demo/workflow.js'), 'utf8');
    const flow = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
    localStorage.setItem('smart-pharmacy.demo.profile.v1', JSON.stringify({ email: 'buyer@example.com' }));
    const draft = { id: 'test-order', ownerEmail: 'seller@example.com', customerEmail: 'BUYER@example.com',
      createdAt: '2026-12-06T00:00:00Z', items: [{ product: 'Sample', quantity: 2, unitPrice: 10000 }], total: 20000 };

    flow.sendDemoOrder(draft);
    assert.equal(flow.listDemoOrders('customer', 'buyer@example.com')[0].state, 'awaiting_customer');
    assert.deepEqual(flow.listDemoOrders('pharmacy', 'other@example.com'), []);
    assert.throws(() => flow.advanceDemoOrder(draft.id, 'pharmacy', 'seller@example.com'));
    assert.throws(() => flow.advanceDemoOrder(draft.id, 'customer', 'other@example.com'));
    flow.advanceDemoOrder(draft.id, 'customer', 'buyer@example.com');
    flow.advanceDemoOrder(draft.id, 'pharmacy', 'seller@example.com');
    assert.equal(flow.listDemoOrders('customer', 'buyer@example.com')[0].state, 'issued');
    assert.equal(flow.listDemoOrders('pharmacy', 'seller@example.com')[0].state, 'issued');
    assert.throws(() => flow.advanceDemoOrder(draft.id, 'pharmacy', 'seller@example.com'));
    assert.throws(() => flow.sendDemoOrder({ ...draft, id: 'unknown-buyer', customerEmail: 'unknown@example.com' }));

    const health = { phone: '', address: '', history: 'Sample history', allergies: 'Sample allergy',
      shareWith: 'seller@example.com', consent: false };
    flow.saveCustomerProfile('buyer@example.com', health);
    assert.equal(flow.sharedHealth('buyer@example.com', 'seller@example.com'), null);
    flow.saveCustomerProfile('buyer@example.com', { ...health, consent: true });
    assert.equal(flow.sharedHealth('buyer@example.com', 'seller@example.com').history, 'Sample history');
    assert.equal(flow.sharedHealth('buyer@example.com', 'other@example.com'), null);
    flow.saveCustomerProfile('buyer@example.com', health);
    assert.equal(flow.sharedHealth('buyer@example.com', 'seller@example.com'), null);
    assert.equal(flow.customerProfile('buyer@example.com').history, 'Sample history');
  } finally {
    if (previous === undefined) delete global.localStorage;
    else global.localStorage = previous;
  }
});
