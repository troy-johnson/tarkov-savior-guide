import type { useFuelCounter } from '../hooks/useFuelCounter';
import { estimatedOpening, fuelPercent, fuelStale, OFFICIAL_COUNTER } from '../lib/fuel';
import { agoText } from '../lib/liveRaid';
import { Toggle } from './ui';

export type FleaMarket = ReturnType<typeof useFuelCounter> & {
  locked: boolean;
  confirmedBy?: string;
  setLocked: (locked: boolean) => void;
};

const number = new Intl.NumberFormat('en-US');
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' });

function OfficialCounter() {
  return <a className="flea-counter__link" href={OFFICIAL_COUNTER} target="_blank" rel="noreferrer">Official fuel counter</a>;
}

function FuelQuestion({ flea }: { flea: FleaMarket }) {
  if (!flea.locked || !flea.shouldConfirm) return null;
  return (
    <div className="flea-counter__row small">
      <b>The fuel goal is reached. Check the flea market in game.</b>
      <div className="flea-counter__row">
        <button type="button" className="btn primary" onClick={() => flea.setLocked(false)}>It's open</button>
        <button type="button" className="btn" onClick={flea.postpone}>Not yet</button>
      </div>
    </div>
  );
}

export function FleaSwitch({ flea, label }: { flea: FleaMarket; label: string }) {
  return (
    <div className="flea-counter__controls small">
      <div className="flea-counter__row">
        <Toggle on={flea.locked} label={label} onChange={flea.setLocked} />
        {flea.locked && !flea.reading ? <OfficialCounter /> : null}
      </div>
      <FuelQuestion flea={flea} />
    </div>
  );
}

export function FleaCounter({ flea }: { flea: FleaMarket }) {
  if (!flea.locked) {
    return (
      <section className="card pad flea-counter flea-counter--open" aria-label="Flea market">
        <div className="flea-counter__row">
          <h2 className="h3">Flea market: open</h2>
          <span className="small muted">{flea.confirmedBy ? `Confirmed by ${flea.confirmedBy}.` : 'From your previous browser setting.'}</span>
        </div>
        <button type="button" className="btn" onClick={() => flea.setLocked(true)}>Undo</button>
      </section>
    );
  }

  const { reading, now } = flea;
  const stale = reading ? fuelStale(reading, now) : false;
  const estimate = reading && !stale ? estimatedOpening(reading) : null;
  const percent = reading ? fuelPercent(reading) : 0;
  return (
    <section className="card pad flea-counter" aria-label="Flea market">
      <h2 className="h3">Flea market: locked</h2>
      {reading ? (
        <>
          <progress className="flea-counter__bar" max={100} value={percent} aria-label="Fuel transferred" />
          <div className="small">{number.format(reading.liters)} of {number.format(reading.target)} liters ({percent}%)</div>
          {estimate ? <div className="small muted">At the current rate: about {day.format(estimate)}.</div> : null}
          <div className="small muted">
            {stale && <b>Fuel reading is stale. </b>}
            Checked {agoText(new Date(reading.checkedAt).toISOString(), now)}.
          </div>
        </>
      ) : null}
      <div className="flea-counter__row small">
        <OfficialCounter />
        <Toggle on={flea.locked} label="Flea market locked" onChange={flea.setLocked} />
      </div>
      <FuelQuestion flea={flea} />
    </section>
  );
}
