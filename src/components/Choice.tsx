// One choice out of a few, as a row of buttons.
export function Choice<T>({ label, options, value, onChange }: { label: string; options: ReadonlyArray<readonly [T, string]>; value: T; onChange: (v: T) => void }) {
  return (
    <div className="guns__choice">
      <span className="label">{label}</span>
      <span className="status small" role="radiogroup" aria-label={label}>
        {options.map(([v, text]) => <button key={text} type="button" role="radio" aria-checked={v === value} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{text}</button>)}
      </span>
    </div>
  );
}
