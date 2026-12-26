import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { carriedHistory } from '../src/lib/raidHistory.ts';
// @ts-expect-error plain JavaScript without types
import { checkRepo, findSquadIds, looksLikeSquadId } from '../scripts/check-squad-ids.mjs';

const raid = (player: string, end: number) => ({ player, map: 'customs', mode: 'regular', start: null, end, exit: 'survived' });

test('raid history follows the players to a new squad ID', () => {
  const old = JSON.stringify([raid('a', 3), raid('b', 1)]);
  const other = JSON.stringify([raid('stranger', 9), raid('a', 3), raid('a', 2)]);
  assert.deepEqual(carriedHistory([old, other, null, 'bad'], ['a', 'b']).map((r) => [r.player, r.end]), [['a', 3], ['a', 2], ['b', 1]]);
  assert.deepEqual(carriedHistory([old], ['c']), []);
  assert.deepEqual(carriedHistory([old], []), []);
});

test('squad IDs are detected, and names in code are not', () => {
  const ids = Array.from({ length: 2000 }, () => randomBytes(18).toString('base64url'));
  assert.ok(ids.filter(looksLikeSquadId).length > 1900);
  for (const name of ['documentPictureInPicture', 'stationLevelRequirements', 'Treestn-Tarkov_Companion']) assert.equal(looksLikeSquadId(name), false);
  const id = ids.find(looksLikeSquadId);
  assert.deepEqual(findSquadIds(`one\nhttps://example.com/#/join/${id}\nthree`), [2]);
});

test('no tracked file contains a squad ID', () => assert.deepEqual(checkRepo(false), []));
