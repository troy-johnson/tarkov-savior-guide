// Checks the game image URL rules, the credits, the "Show game images" switch, and the size of the URL table.
// Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  CREDIT_LINE, bossPortrait, initials, itemIdByName, itemImage, parseShowImages, pickStepPhoto, rescaleWikiThumb, slotState,
  taskImage, traderImage, wikiCredits, wikiFileName, wikiFilePage, wikiThumb, type ImageData, type WikiFile,
} from '../src/lib/gameImages.ts';

const file: WikiFile = ['9/9f/Customs_Banner.png', '20250317202750', 'Muhawi'];
const data: ImageData = {
  built_at: '2026-12-11', attribution: '',
  items: { '707265736574000000000003': 'fnfivesevenfdeironsight0' }, tasks: {}, traders: { odd: 'https://assets.tarkov.dev/odd-trader.png' },
  bosses: { bossBully: 'https://assets.tarkov.dev/reshala-portrait.webp' },
  maps: { Customs: file }, chapters: { 'accidental-witness': ['a/ab/Accidental_Witness_Banner.png', '', 'The3ncy'] },
  extracts: { Customs: { 'Dorms V-Ex': ['e/e1/Dorms_V-Ex.png', '1', 'Muhawi'] } },
  names: { 'machinery key': '5937ee6486f77408994ba448', 'dorm room 314 marked key': '5780cf7f2459777de4559322' },
};

test('the switch: on unless saved "off"; off never shows an image', () => {
  assert.equal(parseShowImages(null), true);
  assert.equal(parseShowImages('on'), true);
  assert.equal(parseShowImages('off'), false);
  assert.equal(slotState(false, 'https://x/y.webp', false), 'off');
  assert.equal(slotState(false, null, true), 'off');
  assert.equal(slotState(true, null, false), 'placeholder');
  assert.equal(slotState(true, 'https://x/y.webp', true), 'failed');
  assert.equal(slotState(true, 'https://x/y.webp', false), 'image');
});

test('tarkov.dev links: built from the ID, with the exceptions from the data', () => {
  assert.equal(itemImage('590a3efd86f77437d351a25b', '512'), 'https://assets.tarkov.dev/590a3efd86f77437d351a25b-512.webp');
  assert.equal(itemImage('590a3efd86f77437d351a25b', 'icon', data), 'https://assets.tarkov.dev/590a3efd86f77437d351a25b-icon.webp');
  assert.equal(itemImage('590a3efd86f77437d351a25b', 'base', data), 'https://assets.tarkov.dev/590a3efd86f77437d351a25b-base-image.webp');
  assert.equal(itemImage('707265736574000000000003', '512', data), 'https://assets.tarkov.dev/fnfivesevenfdeironsight0-512.webp');
  assert.equal(itemImage(null, 'icon'), null);
  assert.equal(taskImage('5936da9e86f7742d65037edf'), 'https://assets.tarkov.dev/5936da9e86f7742d65037edf.webp');
  assert.equal(traderImage('54cb50c76803fa8b248b4571', data), 'https://assets.tarkov.dev/54cb50c76803fa8b248b4571.webp');
  assert.equal(traderImage('odd', data), 'https://assets.tarkov.dev/odd-trader.png');
  assert.equal(bossPortrait('bossBully', data), 'https://assets.tarkov.dev/reshala-portrait.webp');
  assert.equal(bossPortrait('nobody', data), null);
});

test('wiki links: thumbnail width, cache key, file page, and rescaled field-data thumbnails', () => {
  assert.equal(wikiThumb(file, 360), 'https://static.wikia.nocookie.net/escapefromtarkov_gamepedia/images/9/9f/Customs_Banner.png/revision/latest/scale-to-width-down/360?cb=20250317202750');
  assert.equal(wikiThumb(data.chapters['accidental-witness'], 640)?.endsWith('/scale-to-width-down/640'), true);
  assert.equal(wikiThumb(undefined, 100), null);
  assert.equal(wikiFileName(file), 'Customs_Banner.png');
  assert.equal(wikiFilePage(["0/0a/Smuggler's_Boat.png", '', 'x']), "https://escapefromtarkov.fandom.com/wiki/File:Smuggler's_Boat.png");
  assert.equal(rescaleWikiThumb('https://static.wikia.nocookie.net/e/images/a/ab/X.png/revision/latest/scale-to-width-down/480?cb=1', 192),
    'https://static.wikia.nocookie.net/e/images/a/ab/X.png/revision/latest/scale-to-width-down/192?cb=1');
});

test('names and photos: "A or B" finds the first known item; map screenshots are skipped', () => {
  assert.equal(itemIdByName('Machinery key', data), '5937ee6486f77408994ba448');
  assert.equal(itemIdByName('Dorm room 220 key or Dorm room 314 marked key', data), '5780cf7f2459777de4559322');
  assert.equal(itemIdByName('Cash for the transit fee', data), null);
  assert.equal(itemIdByName('Machinery key', null), null);
  const map = { caption: 'Two-story dorms location marked on map', thumb: 'https://w/images/a/ab/Dorms.png/revision/latest' };
  const mapFile = { caption: 'The spot', thumb: 'https://w/images/a/ab/KozlovMap.png/revision/latest' };
  const door = { caption: 'Door to the room, note on the wall', thumb: 'https://w/images/a/ab/Door.png/revision/latest' };
  assert.equal(pickStepPhoto([map, mapFile, door]), door);
  assert.equal(pickStepPhoto([map]), null);
  assert.equal(pickStepPhoto(undefined), null);
  assert.equal(initials('Machinery key'), 'MK');
});

test('credits: the owner\'s credit line, and every wiki file with its uploader', () => {
  assert.equal(CREDIT_LINE, 'Art © Battlestate Games and its licensors · via tarkov.dev / EFT Wiki (CC BY-NC-SA) · Exfil is not affiliated with Battlestate Games');
  const rows = wikiCredits(data, (id) => (id === 'accidental-witness' ? 'Accidental Witness' : id));
  assert.deepEqual(rows.map((r) => [r.group, r.label, r.file, r.user]), [
    ['Map banners', 'Customs', 'Customs_Banner.png', 'Muhawi'],
    ['Chapter banners', 'Accidental Witness', 'Accidental_Witness_Banner.png', 'The3ncy'],
    ['Extract photos', 'Customs · Dorms V-Ex', 'Dorms_V-Ex.png', 'Muhawi'],
  ]);
});

test('images.json: only URLs and credits, small, and a banner for every map and chapter', () => {
  const raw = readFileSync(new URL('../src/data/images.json', import.meta.url), 'utf8');
  assert.ok(raw.length < 60_000, `images.json is ${raw.length} bytes`);
  assert.doesNotMatch(raw, /data:image|base64/);
  const real = JSON.parse(raw) as ImageData;
  const maps = Object.keys(JSON.parse(readFileSync(new URL('../src/data/map-intel.json', import.meta.url), 'utf8')).maps);
  const chapters = JSON.parse(readFileSync(new URL('../src/data/quests.json', import.meta.url), 'utf8')).quests.map((q: { id: string }) => q.id);
  for (const m of maps) assert.ok(real.maps[m], `banner for ${m}`);
  for (const c of chapters) assert.ok(real.chapters[c], `banner for ${c}`);
  for (const f of [...Object.values(real.maps), ...Object.values(real.chapters), ...Object.values(real.extracts).flatMap((x) => Object.values(x))]) {
    assert.match(f[0], /^[0-9a-f]\/[0-9a-f]{2}\/[^/]+$/);
  }
  for (const url of [...Object.values(real.bosses), ...Object.values(real.tasks), ...Object.values(real.traders)]) assert.match(url, /^https:\/\/assets\.tarkov\.dev\//);
});
