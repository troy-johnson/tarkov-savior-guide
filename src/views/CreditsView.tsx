import { seedStoryQuests } from '../data/tasks';
import { fieldData } from '../data/fieldData';
import { useImageData, useShowImages } from '../hooks/useGameImages';
import { CREDIT_LINE, wikiCredits, type CreditRow } from '../lib/gameImages';
import { Toggle } from '../components/ui';

// #/credits: where each game image comes from, and the rights note. Linked from the credit line on every page.
export function CreditsView() {
  const [show, setShow] = useShowImages();
  const data = useImageData(true);
  const title = (id: string) => seedStoryQuests.find((q) => q.id === id)?.title ?? id;
  const rows = data ? wikiCredits(data, title) : [];
  const groups: CreditRow['group'][] = ['Map banners', 'Chapter banners', 'Extract photos'];
  return (
    <main className="page creditspage">
      <div className="sectionhead"><h1 className="h2">Image credits</h1></div>
      <section className="card pad">
        <p><b>{CREDIT_LINE}.</b></p>
        <p className="small">Exfil does not copy the images. Your browser loads each one from tarkov.dev or the Escape from Tarkov Wiki. Exfil has no ads, no sales, and no paid features. The logo, header, app icon, and link preview are Exfil's own art.</p>
        <Toggle on={show} label="Show game images" onChange={setShow} />
        {!show ? <p className="small muted">Game images are off. The app shows names and placeholders instead. This list still names the sources.</p> : null}
      </section>
      <section className="card pad">
        <h2 className="h3">Sources</h2>
        <ul className="small">
          <li>Item images, task images, trader portraits, and boss portraits: <a href="https://tarkov.dev/api" target="_blank" rel="noreferrer">tarkov.dev</a> (json.tarkov.dev). tarkov.dev states no separate licence for these files.</li>
          <li>Map banners, chapter banners, extract photos, step photos, and story item icons: <a href="https://escapefromtarkov.fandom.com/" target="_blank" rel="noreferrer">Escape from Tarkov Wiki</a> contributors, CC BY-NC-SA (<a href="https://www.fandom.com/licensing" target="_blank" rel="noreferrer">fandom.com/licensing</a>). Exfil shows them unchanged, scaled down, or cropped to fit a slot. The wiki marks some game screenshots "Copyright Game".</li>
          <li>{fieldData.attribution.wiki}</li>
        </ul>
        <p className="small muted">Battlestate Games' <a href="https://www.escapefromtarkov.com/legals/rules_of_the_game" target="_blank" rel="noreferrer">Rules of the Game</a> (2.6.7.8) restrict the use of game content on user websites. Attribution does not grant permission. The owner of this site decided to show the images with this credit line, an off switch, and no monetisation.</p>
      </section>
      {data ? (
        <section className="card pad">
          <h2 className="h3">Wiki files</h2>
          <p className="small muted">The uploader is the person who put the file on the wiki, not always the copyright owner.</p>
          {groups.map((g) => (
            <details key={g} className="creditgroup">
              <summary>{g} <span className="muted">{rows.filter((r) => r.group === g).length}</span></summary>
              <ul className="small">
                {rows.filter((r) => r.group === g).map((r) => <li key={r.label + r.file}>{r.label}: <a href={r.page} target="_blank" rel="noreferrer">{r.file}</a> · uploaded by {r.user || 'unknown'}</li>)}
              </ul>
            </details>
          ))}
          <p className="small muted">Built {data.built_at} by scripts/build_images.py.</p>
        </section>
      ) : null}
    </main>
  );
}
