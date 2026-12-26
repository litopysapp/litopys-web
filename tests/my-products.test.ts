// node --experimental-strip-types --test tests/my-products.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fmtDay, litopysLicenseLine, litographLicenseLine, litographBuildBlock, purchasedFonts } from '../src/lib/my-products.ts';

test('fmtDay', () => {
  assert.equal(fmtDay('2026-12-26T10:00:00Z'), '26.12.2026');
  assert.equal(fmtDay(null), '—');
});

test('perpetual', () => {
  assert.deepEqual(litopysLicenseLine({ type: 'full', expiresAt: null, createdAt: '2026-01-01' }, 2), { title: 'Повна', detail: 'безстрокова · 2 ПК' });
  assert.deepEqual(litopysLicenseLine({ type: 'full', expiresAt: '2027-01-31T10:00:00Z', createdAt: '2026-01-01' }, 2), { title: 'Повна', detail: 'до 31.01.2027 · 2 ПК' });
  assert.equal(litopysLicenseLine(null, 0), null);
});

test('no license', () => {
  assert.equal(litographLicenseLine(null), null);
  assert.equal(litographLicenseLine({ license: null, access: { phase: 'trial', canBuild: true } }), null);
  assert.deepEqual(litographLicenseLine({ license: { type: 'litograph', expiresAt: '2027-01-31' }, access: { phase: 'active', fullEndsAt: '2027-01-31T10:00:00Z' } }), { title: 'Місячна', detail: 'діє до 31.01.2027' });
  assert.equal(litographBuildBlock({ access: { canBuild: true } }), null);
});

test('grace', () => {
  assert.equal(litographBuildBlock({ access: { phase: 'grace', canBuild: false, closesAt: '2026-12-29T10:00:00Z' } }), 'Скінчилась, лише перегляд до 29.12.2026');
});

test('server index', () => {
  const orders = [{ id: 5, status: 'Виконано', createdAt: '2026-12-20T10:00:00Z', items: [{ id: 'font-litopys-1', name: 'Шрифт Litopys-1', confirmed: true, downloadFile: 'Litopys-1.zip', index: 2 }] }];
  assert.equal(purchasedFonts(orders)[0].itemIndex, 2);
});

test('dedupes', () => {
  const orders = [
    { id: 9, status: 'Виконано', createdAt: '2026-12-20T10:00:00Z', items: [{ id: 'font-litopys-3', name: 'Шрифт Litopys-3', confirmed: true, downloadFile: 'Litopys-3.zip' }, { id: 'litopys-full', name: 'Літопис' }] },
    { id: 4, status: 'Відхилено', createdAt: '2026-12-01T10:00:00Z', items: [{ id: 'font-litopys-3', name: 'Шрифт Litopys-3' }] },
  ];
  assert.deepEqual(purchasedFonts(orders), [{ name: 'Litopys-3', orderId: 9, itemIndex: 0, boughtAt: '2026-12-20T10:00:00Z', state: 'ready' }]);
});
