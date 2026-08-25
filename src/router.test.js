import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseRoute } from './router.js';

describe('parseRoute', () => {
  it('maps the root path to checkout', () => {
    assert.deepEqual(parseRoute('/'), { name: 'checkout' });
    assert.deepEqual(parseRoute(''), { name: 'checkout' });
  });

  it('maps a booking path to the organizer page', () => {
    assert.deepEqual(parseRoute('/booking/abc-123'), { name: 'booking', token: 'abc-123' });
  });

  it('maps a pay path to the guest page', () => {
    assert.deepEqual(parseRoute('/pay/abc-123'), { name: 'pay', token: 'abc-123' });
  });

  it('ignores a trailing slash', () => {
    assert.deepEqual(parseRoute('/pay/abc-123/'), { name: 'pay', token: 'abc-123' });
  });

  it('reports anything else as not found', () => {
    assert.deepEqual(parseRoute('/booking'), { name: 'not-found' });
    assert.deepEqual(parseRoute('/pay/abc/extra'), { name: 'not-found' });
    assert.deepEqual(parseRoute('/whatever'), { name: 'not-found' });
  });
});
