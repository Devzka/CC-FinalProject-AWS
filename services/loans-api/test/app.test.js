// API tests with an in-memory repository (no database needed): npm test
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp } = require('../src/app');

function fakeRepo() {
  const rows = new Map();
  let next = 1;
  return {
    async ping() {},
    async list(status) { return [...rows.values()].filter((r) => !status || r.status === status); },
    async get(id) { return rows.get(id) || null; },
    async create(v) {
      const row = { id: next++, ...v, status: 'borrowed', returned_at: null };
      rows.set(row.id, row);
      return row;
    },
    async update(id, changes) { Object.assign(rows.get(id), changes); return rows.get(id); },
    async remove(id) { return rows.delete(id); },
  };
}

async function withServer(fn) {
  const server = createApp(fakeRepo()).listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await fn(base); } finally { server.close(); }
}

const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const sample = {
  borrower_name: 'Rina', borrower_id: '23/512345/TK/56789',
  equipment_name: 'Epson Projector', equipment_code: 'PRJ-004',
  loan_date: '2026-12-01', due_date: '2026-12-08',
};

test('full CRUD flow', () => withServer(async (base) => {
  let res = await fetch(`${base}/loans`, json('POST', sample));
  assert.strictEqual(res.status, 201);
  const created = await res.json();
  assert.strictEqual(created.status, 'borrowed');
  assert.strictEqual(created.quantity, 1);

  res = await fetch(`${base}/loans`);
  assert.strictEqual((await res.json()).length, 1);

  res = await fetch(`${base}/loans/${created.id}`, json('PUT', { due_date: '2026-12-15' }));
  assert.strictEqual((await res.json()).due_date, '2026-12-15');

  res = await fetch(`${base}/loans/${created.id}`, json('PUT', { status: 'returned' }));
  const returned = await res.json();
  assert.strictEqual(returned.status, 'returned');
  assert.ok(returned.returned_at);
  assert.strictEqual(returned.is_overdue, false);

  res = await fetch(`${base}/loans/${created.id}`, json('PUT', { status: 'borrowed' }));
  assert.strictEqual(res.status, 409);

  res = await fetch(`${base}/loans/${created.id}`, { method: 'DELETE' });
  assert.strictEqual(res.status, 204);
  res = await fetch(`${base}/loans/${created.id}`);
  assert.strictEqual(res.status, 404);
}));

test('rejects invalid input', () => withServer(async (base) => {
  let res = await fetch(`${base}/loans`, json('POST', { ...sample, due_date: '2026-11-01' }));
  assert.strictEqual(res.status, 400);
  res = await fetch(`${base}/loans`, json('POST', { borrower_name: 'x' }));
  assert.strictEqual(res.status, 400);
  res = await fetch(`${base}/loans/abc`);
  assert.strictEqual(res.status, 400);
  res = await fetch(`${base}/loans?status=lost`);
  assert.strictEqual(res.status, 400);
  res = await fetch(`${base}/loans`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad' });
  assert.strictEqual(res.status, 400);
}));

test('marks overdue loans', () => withServer(async (base) => {
  const res = await fetch(`${base}/loans`, json('POST', { ...sample, loan_date: '2020-01-01', due_date: '2020-01-02' }));
  assert.strictEqual((await res.json()).is_overdue, true);
}));
