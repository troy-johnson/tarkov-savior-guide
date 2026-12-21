import test from 'node:test';
import assert from 'node:assert/strict';
import { matchNames, prerequisites, scanLogs } from '../src/lib/questHistory.ts';
import type { TraderTask } from '../src/lib/traderTasks.ts';

function log(session: string, kind: string, text: string) {
  const file = new File([text], `s ${kind}_000.log`);
  Object.defineProperty(file, 'webkitRelativePath', { value: `Logs/${session}/${file.name}` });
  return file;
}
const header = (minute: number) => `2026-12-08 19:${minute}:44.001 +01:00|1.1|Info|`;
const mode = (minute: number, name: string) => `${header(minute)}application|Session mode: ${name}\r\n`;
const notify = (minute: number, type: number, id: string) =>
  `${header(minute)}push-notifications|Got notification | ChatMessageReceived\r\n{\r\n"message":{"type":${type},"templateId":"${id.repeat(24)} description"}\r\n}\r\n`;
const scan = (files: File[], m: 'regular' | 'seasonal' | 'pve') => scanLogs(files, m, '2026-12-08T19:12', () => {});

test('logs separate sessions, modes and resets even when the files arrive out of order', async () => {
  const files = [
    log('one', 'push-notifications', notify(11, 12, 'a') + notify(12, 10, 'b') + notify(14, 12, 'c') + notify(16, 10, 'd') + notify(18, 10, 'e')),
    log('one', 'application', mode(10, 'Regular') + mode(13, 'Pve') + mode(15, 'PvpSeason') + mode(17, 'Other')),
    log('two', 'push-notifications', notify(12, 12, 'f')),
  ];
  assert.deepEqual(await scan(files, 'regular'), [{ id: 'b'.repeat(24), status: 'in_progress' }]);
  assert.deepEqual(await scan(files, 'pve'), [{ id: 'c'.repeat(24), status: 'done' }]);
  assert.deepEqual(await scan(files, 'seasonal'), [{ id: 'd'.repeat(24), status: 'in_progress' }]);
});

test('retries replace failures, completions stay done and unrelated messages are ignored', async () => {
  const files = [
    log('one', 'application', mode(10, 'Regular')),
    log('one', 'push-notifications', notify(12, 11, 'a') + notify(13, 10, 'a') + notify(14, 12, 'b') +
      notify(15, 11, 'b') + notify(16, 11, 'c') + notify(17, 9, 'd') + notify(18, 10, 'x')),
  ];
  assert.deepEqual(await scan(files, 'regular'), [
    { id: 'a'.repeat(24), status: 'in_progress' }, { id: 'b'.repeat(24), status: 'done' }, { id: 'c'.repeat(24), status: 'blocked' },
  ]);
});

test('screenshots keep the most specific name, ignore duplicate titles and deduplicate rows', () => {
  const tasks = ['Hot Wheels', "Hot Wheels - Let's Try Again", 'Battery Change', 'Battery Change', 'Test Drive - Part 1']
    .map((name, i) => ({ name, id: String(i) } as TraderTask));
  assert.deepEqual(matchNames("HOT WHEELS — LET’S TRY AGAIN\nBattery Change\nTest Drive Part 10\nHot Wheels Let's Try Again", tasks),
    { ids: ['1'], skipped: 1 });
});

test('infer only mandatory completions, respecting explicit progress, failures and alternate requirements', () => {
  const tasks = [
    { id: 'a', requires: [{ task: 'b', status: ['complete'] }, { task: 'c', status: ['active', 'complete'] },
      { task: 'd', status: ['complete', 'failed'] }, { task: 'e', status: ['complete'] }] },
    { id: 'b', requires: [{ task: 'f', status: ['complete'] }] },
    ...['c', 'd', 'e', 'f'].map(id => ({ id })),
  ] as TraderTask[];
  const current = (id: string) => id === 'e' ? 'blocked' : 'not_started';
  assert.deepEqual(prerequisites(tasks, [{ id: 'a', status: 'in_progress' }], current),
    [{ id: 'b', status: 'done' }, { id: 'f', status: 'done' }]);
  assert.deepEqual(prerequisites(tasks, [{ id: 'a', status: 'done' }, { id: 'b', status: 'blocked' }], current), []);
});
