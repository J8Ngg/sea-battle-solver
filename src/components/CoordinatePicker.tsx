interface Props {
  size:number;
  row:number|null;
  column:number|null;
  onAim:(axis:'row'|'column',value:number)=>void;
}

/** An optional alternative to tiny board cells. Both axes select only; recording
 * remains an explicit Miss / Hit / Sink action in the existing shot controls. */
export function CoordinatePicker({size,row,column,onAim}:Props) {
  return <section className="coordinate-picker" aria-label="Large coordinate picker">
    <p className="muted">Choose a row and column, then record the result. Tap another letter or number to correct your selection.</p>
    {(['row','column'] as const).map(axis=><fieldset key={axis}>
      <legend>{axis==='row' ? 'Row' : 'Column'}</legend>
      <div className="coordinate-buttons">
        {Array.from({length:size},(_,i)=>{
          const label=axis==='row' ? String.fromCharCode(65+i) : String(i+1);
          return <button key={i} type="button" aria-label={`${axis==='row'?'Row':'Column'} ${label}`}
            aria-pressed={(axis==='row'?row:column)===i} onClick={()=>onAim(axis,i)}>{label}</button>;
        })}
      </div>
    </fieldset>)}
  </section>;
}
