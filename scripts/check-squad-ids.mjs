// Fails when a file contains what looks like a squad ID. A squad ID works like a password, and this repo is public.
// Usage: node scripts/check-squad-ids.mjs [--staged]. It never prints the ID.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28 });
// Generated game data and lock files hold many random codes, but no squad IDs.
const SKIP = /\.(png|jpe?g|webp|gif|ico|svg|woff2?|exe|pdf|gz|wasm)$|(^|\/)(package-lock\.json|go\.sum)$|^public\/|^src\/data\/.*\.json$/;
const ALLOWED = new Set(['TestSquadAAAAAAAAAAAAAAA', 'OtherSquadBBBBBBBBBBBBBB', 'AbCdEfGhIjKlMnOpQrStUvWx', 'EFT_TAAH_Woods_House_Map']);
const kind = (c) => (/[a-z]/.test(c) ? 'a' : /[A-Z]/.test(c) ? 'A' : /\d/.test(c) ? '0' : '-');

// The Worker makes 24-character IDs from A-Z, a-z, 0-9, "-" and "_". Names in code have few changes of character type.
export function looksLikeSquadId(token) {
  if (ALLOWED.has(token) || !/^[\w-]{24}$/.test(token) || !/[a-z]/.test(token) || !/[A-Z]/.test(token)) return false;
  const changes = [...token].filter((c, i) => i && kind(c) !== kind(token[i - 1])).length;
  return changes >= (/[\d_-]/.test(token) ? 8 : 10);
}

export function findSquadIds(text) {
  return text.split('\n').flatMap((line, i) =>
    (line.match(/(?<![\w-])[\w-]{24}(?![\w-])/g) ?? []).some(looksLikeSquadId) ? [i + 1] : []);
}

export function checkRepo(staged) {
  const files = (staged ? git('diff', '--cached', '--name-only', '-z', '--diff-filter=ACMR') : git('ls-files', '-z')).split('\0');
  return files.filter((f) => f && !SKIP.test(f)).flatMap((f) => findSquadIds(git('show', `:${f}`)).map((n) => `${f}:${n}`));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const found = checkRepo(process.argv.includes('--staged'));
  if (found.length) {
    console.error(`These lines look like they contain a squad ID. Remove it, because this repo is public:\n${found.join('\n')}`);
    process.exit(1);
  }
}
