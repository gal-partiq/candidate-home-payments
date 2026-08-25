import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getEventBySlug, getPackage } from '../server/events.js';
import { validateShares } from '../server/validation.js';
import { guestsOverOrganizer, splitEvenly } from './format.js';

const event = getEventBySlug('desert-night');
const triple = getPackage(event, 'triple-room');

describe('splitEvenly', () => {
  it('divides a price that splits exactly', () => {
    assert.deepEqual(splitEvenly(2700, 3), ['900', '900', '900']);
  });

  it('gives the remainder to the organizer', () => {
    assert.deepEqual(splitEvenly(2701, 3), ['901', '900', '900']);
    assert.deepEqual(splitEvenly(2702, 3), ['902', '900', '900']);
  });

  it('produces a division the server accepts', () => {
    const shares = splitEvenly(triple.price, triple.participantCount).map(Number);
    assert.deepEqual(validateShares(shares, triple), {});
  });

  it('never gives a guest more than the organizer, for any remainder', () => {
    for (let price = 2700; price <= 2708; price += 1) {
      const shares = splitEvenly(price, 3).map(Number);
      assert.equal(shares.reduce((sum, share) => sum + share, 0), price);
      assert.equal(shares.every((share) => share <= shares[0]), true);
    }
  });
});

describe('guestsOverOrganizer', () => {
  it('finds no one while the organizer pays the most', () => {
    assert.deepEqual(guestsOverOrganizer(['900', '900', '900']), []);
    assert.deepEqual(guestsOverOrganizer(['2700', '0', '0']), []);
  });

  it('names each guest assigned more than the organizer', () => {
    assert.deepEqual(guestsOverOrganizer(['899', '901', '900']), [1, 2]);
    assert.deepEqual(guestsOverOrganizer(['900', '1800', '0']), [1]);
  });

  it('says nothing until the organizer has an amount', () => {
    assert.deepEqual(guestsOverOrganizer(['', '900', '900']), []);
  });

  it('ignores guests who have not been given an amount yet', () => {
    assert.deepEqual(guestsOverOrganizer(['900', '', '1000']), [2]);
  });
});
