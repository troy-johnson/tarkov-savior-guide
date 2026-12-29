import { useEffect, useRef, useState } from 'react';
import { seedStoryQuests, seedQuestSteps } from '../data/tasks';
import { useTaskData } from '../data/traderTaskData';
import type { PlayMode } from '../lib/playMode';
import { routeHash } from '../hooks/useRoute';
import { searchItems, type ItemsIndex } from '../lib/items';
import { RAID_MAPS, mapSlug } from '../lib/maps';

export function UniversalSearch({ mode }: { mode: PlayMode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k') return;
      e.preventDefault();
      setOpen(true);
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  return <>
    <button className="btn dark searchbtn" aria-label="Search Exfil" aria-keyshortcuts="Control+k Meta+k" title="Search Exfil" onClick={() => setOpen(true)}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="10" cy="10" r="6" /><path d="m15 15 5 5" /></svg>
      <span>Search · Ctrl+K</span>
    </button>
    {open && <Results mode={mode} close={() => setOpen(false)} />}
  </>;
}

function Results({ mode, close }: { mode: PlayMode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [index, setIndex] = useState<ItemsIndex | null>(null);
  const [failed, setFailed] = useState(false);
  const { data, error } = useTaskData(mode);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector('input')?.focus();
    import('../data/items-index.json').then(m => setIndex(m.default as unknown as ItemsIndex)).catch(() => setFailed(true));
    return () => dialog.close();
  }, []);
  const q = query.trim().toLowerCase();
  const hits: { category: string; title: string; href: string }[] = [];
  const match = (group: string, title: string, href: string) => {
    if (q && title.toLowerCase().includes(q)) hits.push({ category: group, title, href });
  };
  for (const map of RAID_MAPS) match('Locations', map, routeHash({ view: 'planner', map: mapSlug(map) }));
  for (const chapter of seedStoryQuests) match('Story', chapter.title, routeHash({ view: 'journal', chapter: chapter.id }));
  for (const step of seedQuestSteps) match('Story', step.title, routeHash({ view: 'journal', chapter: step.quest_id, step: step.id }));
  for (const task of data?.tasks ?? []) match('Quests', task.name, routeHash({ view: 'quests', map: 'search', task: task.id }));
  if (index && q) {
    for (const id of searchItems(index, q, 100)) {
      const [title] = index.items[id];
      hits.push({ category: /\bkey(?:card)?s?\b/i.test(title) ? 'Keys' : 'Items', title, href: routeHash({ view: 'items', query: title }) });
    }
  }
  const visible = hits.filter(h => category === 'All' || category === h.category)
    .sort((a, b) => Number(b.title.toLowerCase() === q) - Number(a.title.toLowerCase() === q));
  return <dialog className="card pad" ref={ref} onCancel={close} aria-label="Search Exfil"
    style={{ position: 'fixed', margin: 'auto', width: 'min(600px, 94vw)', maxHeight: '80dvh', color: 'var(--text)' }}>
    <div className="sectionhead"><h2 className="h2">Search Exfil</h2><button className="btn" onClick={close}>Close</button></div>
    <input className="field itemsearch" type="search" aria-label="Search Exfil" placeholder="Item, key, quest, story or map" value={query}
      onChange={e => setQuery(e.target.value)} onKeyDown={e => {
        if (e.key === 'Enter' && visible.length) { window.location.hash = visible[0].href; close(); }
      }} />
    <div className="bringfilter">{['All', 'Story', 'Quests', 'Items', 'Keys', 'Locations'].map(f =>
      <button key={f} className={category === f ? 'btn primary' : 'btn'} aria-pressed={category === f} onClick={() => setCategory(f)}>{f}</button>)}</div>
    {failed || error ? <p role="alert">Some search data could not load.</p> : !index || !data ? <p>Loading…</p> :
      q && !visible.length ? <p>No matches. Try a shorter name.</p> : null}
    {visible.slice(0, 50).map(h => <a key={h.href} href={h.href} className="row" onClick={close}>
      <span className="small muted">{h.category}</span> {h.title}
    </a>)}
  </dialog>;
}
