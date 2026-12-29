import { Toggle } from './ui';

export type FleaMarket = {
  locked: boolean;
  confirmedBy?: string;
  setLocked: (locked: boolean) => void;
};

export function FleaSwitch({ flea, label }: { flea: FleaMarket; label: string }) {
  return (
    <div className="flea-market__row small">
      <Toggle on={flea.locked} label={label} onChange={flea.setLocked} />
      {flea.locked && (
        <a className="flea-market__link" href="https://www.escapefromtarkov.com/counter/untar-control" target="_blank" rel="noreferrer">
          Official fuel counter
        </a>
      )}
    </div>
  );
}

export function FleaMarketCard({ flea, isSquad }: { flea: FleaMarket; isSquad: boolean }) {
  if (!flea.locked) {
    return (
      <section className="card pad flea-market flea-market--open" aria-label="Flea market">
        <div className="flea-market__row">
          <h2 className="h3">Flea market: open</h2>
          <span className="small muted">{flea.confirmedBy ? `Confirmed by ${flea.confirmedBy}.` : 'From your previous browser setting.'}</span>
        </div>
        <button type="button" className="btn" onClick={() => flea.setLocked(true)}>Undo</button>
      </section>
    );
  }

  return (
    <section className="card pad flea-market" aria-label="Flea market">
      <h2 className="h3">Flea market: locked</h2>
      <div className="small muted">
        It opens when players transfer a total of 8 million liters of fuel. When it opens in game, turn this off{isSquad ? ' for your squad' : ''}.
      </div>
      <FleaSwitch flea={flea} label="Flea market locked" />
    </section>
  );
}
