import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Board } from './components/Board';
import { CoordinatePicker } from './components/CoordinatePicker';
import { coordinate } from './engine/coordinates';
import { hitChance } from './engine/format';
import { derive, initialHistory } from './engine/gameState';
import { DEFAULT_RULES, newGame } from './engine/types';
import { decodeSave, encodeSave, restore, SAVE_KEY } from './persistence/storage';
import { encodePreferences, PREFERENCES_KEY, restorePreferences, type Preferences } from './persistence/preferences';
import { gameSession, startSession, type TapMode } from './state/gameSession';
import { useSolver } from './state/useSolver';

function loadInitial() {
  try { return restore(localStorage); }
  catch { return { history: initialHistory(), warning: 'Browser storage is unavailable. Export your game before closing this tab.', recovery: undefined }; }
}
function download(contents: string, name: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = name; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [initial] = useState(loadInitial);
  const [session, dispatch] = useReducer(gameSession, initial.history, startSession);
  const {history,selected,draft,error,mode:sticky}=session;
  const [storageWarning, setStorageWarning] = useState(initial.warning ?? '');
  const [recovery, setRecovery] = useState(initial.recovery);
  const [saving, setSaving] = useState(!initial.recovery);
  const [newGameOpen, setNewGameOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const [initialPreferences]=useState(restorePreferences);
  const [preferences,setPreferences]=useState(initialPreferences.values);
  const [preferencesWarning,setPreferencesWarning]=useState(initialPreferences.warning??'');
  const {heatmap,strategy,budget,theme}=preferences;
  const [largeControls,setLargeControls]=useState(false);
  const [hitContinues, setHitContinues] = useState(history.present.rules.hitContinues);
  const importInput = useRef<HTMLInputElement>(null);
  const state = history.present;
  const d = useMemo(() => derive(state), [state]);
  const solver = useSolver(state, { strategy, maxNodes: budget, maxMs: budget > 8_000 ? 2500 : 700 });
  const result = solver.result;
  const selectedSunk = selected !== null && d.sunk.has(selected);

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(()=>{
    try {localStorage.setItem(PREFERENCES_KEY,encodePreferences(preferences));}
    catch {setPreferencesWarning('Preferences cannot be saved in this browser.');}
  },[preferences]);
  useEffect(() => {
    if (!saving) return;
    const persist=()=>{
      try { localStorage.setItem(SAVE_KEY, encodeSave(history)); }
      catch { setStorageWarning('Could not save in this browser. Export your game before closing this tab.'); }
    };
    const onVisibility=()=>{if(document.visibilityState==='hidden') persist();};
    persist();
    window.addEventListener('pagehide',persist);
    document.addEventListener('visibilitychange',onVisibility);
    return ()=>{window.removeEventListener('pagehide',persist);document.removeEventListener('visibilitychange',onVisibility);};
  }, [history, saving]);

  function preference<K extends keyof Preferences>(key:K,value:Preferences[K]) {
    setPreferences(current=>({...current,[key]:value}));
  }
  function startNewGame() {
    dispatch({type:'commit',action:{ type: 'replace', state: newGame({ ...DEFAULT_RULES, hitContinues }) }});
    setNewGameOpen(false); setSaving(true); setRecovery(undefined); setStorageWarning(''); dispatch({type:'mode',value:'select'});
  }
  async function importSave(file?: File) {
    if (!file) return;
    try {
      if (file.size > 2_000_000) throw new Error('Import is limited to 2 MB.');
      const imported = decodeSave(await file.text());
      // Import is itself one undoable transaction; never erase the current history.
      dispatch({type:'commit',action:{ type: 'replace', state: imported.present }});
      setSaving(true); setRecovery(undefined); setStorageWarning(''); dispatch({type:'mode',value:'select'});
      setHitContinues(imported.present.rules.hitContinues);
    } catch (cause) { dispatch({type:'message',message:cause instanceof Error ? cause.message : 'Could not import this file.'}); }
    if (importInput.current) importInput.current.value = '';
  }
  const shotLabel = selected === null ? 'Select a square to record a result' : `${coordinate(selected, state.rules.size)} selected`;
  const totalShips = state.rules.fleet.length;

  return <div className="app-shell">
    <header className="header">
      <div className="wordmark"><span className="brand-mark" aria-hidden="true">▦</span><h1>Sea Battle <span>Solver</span></h1></div>
      <nav aria-label="Game controls">
        <button onClick={() => d.observed.size ? setNewGameOpen(true) : startNewGame()}>New game</button>
        <button aria-expanded={settings} onClick={() => setSettings(!settings)}>Settings</button>
      </nav>
    </header>

    {storageWarning && <section className="notice" role="alert"><p>{storageWarning}</p>
      {recovery && <div className="button-row"><button onClick={() => download(recovery, 'sea-battle-recovery.json')}>Export original save</button><button onClick={() => { setSaving(true); setRecovery(undefined); setStorageWarning(''); }}>Use this new save</button></div>}
    </section>}
    {preferencesWarning && <p className="notice" role="status">{preferencesWarning}</p>}

    {newGameOpen && <section className="notice" role="dialog" aria-label="Start a new game" aria-modal="false">
      <p>Start a fresh 10 × 10 game? Your current game will remain available with Undo.</p>
      <div className="button-row"><button className="primary" onClick={startNewGame}>Start new game</button><button onClick={() => setNewGameOpen(false)}>Cancel</button></div>
    </section>}

    {settings && <section className="settings" aria-label="Settings">
      <h2>Preferences</h2>
      <div className="settings-grid">
        <label>Appearance<select value={theme} onChange={e => preference('theme',e.target.value as Preferences['theme'])}><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
        <label>Strategy<select value={strategy} onChange={e => preference('strategy',e.target.value as Preferences['strategy'])}><option value="hit">Immediate hit chance</option><option value="information">Information gain · exact positions</option></select></label>
        <label>Search budget<select value={budget} onChange={e => preference('budget',Number(e.target.value) as Preferences['budget'])}><option value={8000}>Standard · up to 0.7 s</option><option value={80000}>Deeper · up to 2.5 s</option></select></label>
        <label>Turns in new games<select value={String(hitContinues)} onChange={e => setHitContinues(e.target.value === 'true')}><option value="true">Hit continues, miss ends turn</option><option value="false">Every shot ends the turn</option></select></label>
      </div>
      <p className="muted">Information gain uses exact miss / hit / sink outcomes when enumeration finishes, and the baseline otherwise. Neither strategy claims to minimize total shots or turns.</p>
      <div className="button-row"><button onClick={() => download(encodeSave(history), 'sea-battle-save.json')}>Export game</button><button onClick={() => importInput.current?.click()}>Import game</button></div>
      <input type="file" ref={importInput} accept=".json,application/json" hidden onChange={e => void importSave(e.target.files?.[0])} />
    </section>}

    <main>
      <section className="play-area" aria-label="Game board and shot entry">
        <div className="recommendation" aria-live="polite" aria-atomic="true">
          <div><p className="eyebrow">{result?.status === 'complete' ? 'FLEET CLEARED' : 'NEXT SHOT'}</p>
            <button className="next-coordinate" disabled={result?.recommendation == null || draft !== null} onClick={() => { if (result?.recommendation != null) dispatch({type:'select',cell:result.recommendation,selectionOnly:true}); }}>
              {solver.pending ? '···' : result?.status === 'complete' ? 'Done.' : result?.recommendation != null ? coordinate(result.recommendation, state.rules.size) : '—'}
            </button>
          </div>
          <div className="recommendation-context">
            <span className="method">{solver.pending ? 'Checking fleet…' : result?.status === 'impossible' ? 'Conflicting evidence' : result?.status === 'unresolved' ? 'Budget reached' : result?.method ?? 'Unavailable'}</span>
            {result?.recommendation != null && <p>{result.probabilities
              ? `${result.forced.includes(result.recommendation) ? 'Forced hit · ' : ''}${hitChance(result.probabilities[result.recommendation])} hit chance`
              : 'Relative placement score'}</p>}
            <p className="muted">{state.hits.length ? 'Targeting unresolved hits' : `${d.remaining.length} ships remaining`}</p>
          </div>
        </div>
        {result?.status==='ready' && <div className="inference-status" aria-live="polite">
          {result.strategyRequested==='information' && result.fallbackReason==='search-budget' && <p>Information gain unavailable within search budget. Using legal-placement heuristic.</p>}
          {result.certification==='recommendation-only' && <p className="muted">The recommended square can hold a ship in at least one complete legal fleet. This is not a guarantee of a hit.</p>}
        </div>}
        {solver.error && <p className="notice" role="alert">{solver.error}</p>}
        {result && (result.status === 'impossible' || result.status === 'unresolved') && <p className="notice" role="alert">{result.explanation}</p>}

        <Board state={state} selected={selected} onSelect={cell=>dispatch({type:'select',cell})} sinkDraft={draft} result={result?.status==='ready'?result:undefined} heatmap={heatmap} />
        <div className="board-footer"><button className="large-controls-toggle" aria-expanded={largeControls} onClick={()=>{setLargeControls(!largeControls);dispatch({type:'mode',value:'select'});}}>Large controls</button><span>Rows A–{String.fromCharCode(64 + state.rules.size)} · 1–{state.rules.size}</span><label className="check"><input type="checkbox" checked={heatmap} onChange={e => preference('heatmap',e.target.checked)} /> Heatmap</label></div>
        {heatmap && <p className="heatmap-legend">{result?.status!=='ready' ? 'No current heatmap. Waiting for a valid recommendation.' : result.method==='Exact' ? `Darker = ${result.strategyUsed==='information'?'more expected information (bits)':'higher exact hit probability'}. All positive-scoring cells occur in legal complete fleets.` : 'Darker = higher relative placement score, not probability. Only the recommended square is certified; other shaded squares may not fit any complete legal fleet.'}</p>}

        <section className="shot-controls" aria-label="Shot controls">
          <div className="selection-row"><strong role="status" aria-label="Selected coordinate">{draft ? `Confirm ship · ${draft.length} segment${draft.length === 1 ? '' : 's'}` : shotLabel}</strong>
            <div className="history-controls"><button aria-label="Undo" disabled={!history.past.length} onClick={() => dispatch({type:'undo'})}>↶</button><button aria-label="Redo" disabled={!history.future.length} onClick={() => dispatch({type:'redo'})}>↷</button></div>
          </div>
          {largeControls && <CoordinatePicker size={state.rules.size} row={session.row} column={session.column} onAim={(axis,value)=>dispatch({type:'aim',axis,value})}/>}
          {draft ? <>
            <p className="muted">Tap squares to adjust the full ship. Confirm only after the game reports it sunk.</p>
            <p className="draft-coordinates">{[...draft].sort((a,b) => a-b).map(c => coordinate(c, state.rules.size)).join(' · ') || 'No segments selected'}</p>
            {largeControls && <button disabled={selected===null} onClick={()=>dispatch({type:'toggle-segment'})}>{selected===null ? 'Select a segment' : `${draft.includes(selected)?'Remove':'Add'} ${coordinate(selected,state.rules.size)} ${draft.includes(selected)?'from':'to'} ship`}</button>}
            <div className="button-row"><button className="primary" disabled={!draft.length} onClick={() => dispatch({type:'confirm-sink'})}>Confirm sunk ({draft.length})</button><button onClick={() => dispatch({type:'cancel-sink'})}>Cancel sink</button></div>
          </> : <>
            <div className="shot-buttons">
              <button disabled={selected === null || selectedSunk} onClick={() => dispatch({type:'mark',value:'miss'})}><span aria-hidden="true">×</span> Miss</button>
              <button disabled={selected === null || selectedSunk} onClick={() => dispatch({type:'mark',value:'hit'})}><span aria-hidden="true">+</span> Hit</button>
              <button className="primary" disabled={selected === null || selectedSunk} onClick={() => dispatch({type:'start-sink'})}>Sink ship</button>
            </div>
            <div className="edit-row">
              <label>Tap mode<select aria-label="Tap mode" value={sticky} onChange={e => {dispatch({type:'mode',value:e.target.value as TapMode});if(e.target.value!=='select')setLargeControls(false);}}><option value="select">Select & edit</option><option value="miss">Quick miss</option><option value="hit">Quick hit</option></select></label>
              {selectedSunk ? <button onClick={() => dispatch({type:'reopen'})}>Reopen ship</button>
                : <button disabled={selected === null} onClick={() => dispatch({type:'mark',value:'clear'})}>Clear cell</button>}
            </div>
          </>}
          {error && <p className="notice" role="alert">{error}</p>}
        </section>
        <div className="legend" aria-label="Board legend"><span>× Miss</span><span>+ Hit</span><span>■ Sunk</span><span>· Excluded</span><span>□ Next</span></div>
      </section>

      <aside className="sidebar">
        <section className="fleet" aria-label="Remaining fleet"><div className="section-heading"><h2>Remaining fleet</h2><span>{state.sunk.length} / {totalShips} sunk</span></div>
          {[...new Set(state.rules.fleet)].sort((a,b) => b-a).map(length => {
            const total = state.rules.fleet.filter(n => n === length).length;
            const left = d.remaining.filter(n => n === length).length;
            return <div className="fleet-row" key={length}><span className="ship-shape" aria-hidden="true">{'■'.repeat(length)}</span><span>{length}-cell</span><strong aria-label={`${length}-cell ships remaining: ${left}`}>{left}<span className="muted"> / {total}</span></strong></div>;
          })}
          {state.sunk.length > 0 && <details><summary>Sunk ships</summary><ul className="sunk-list">{state.sunk.map(ship => <li key={ship[0]}>{ship.map(c => coordinate(c, state.rules.size)).join(' · ')}</li>)}</ul></details>}
        </section>

        <section className="reasoning"><h2>Why this shot?</h2><p>{solver.pending ? 'Checking your current observations against the remaining fleet…' : result?.explanation ?? solver.error}</p>
          {result?.configurations != null && <p className="muted">{result.configurations.toLocaleString()} legal configuration{result.configurations === 1 ? '' : 's'} fully enumerated.</p>}
        </section>
        <details className="advanced"><summary>Game details & corrections</summary>
          <p>{state.rules.noTouch ? 'Ships cannot touch, including diagonally.' : 'Ships may touch but cannot overlap.'} {state.rules.hitContinues ? 'Hit continues the turn; miss ends it.' : 'Each shot ends the turn.'}</p>
          <p>Hit means the ship is still afloat. To record a final hit, use Sink ship and confirm every segment. To fix a sink, select it and choose Reopen ship.</p>
          <p>Turns follow a community GamePigeon reference; current app behavior has not been independently verified.</p>
          <div className="button-row"><button disabled={selected === null || selectedSunk} onClick={() => dispatch({type:'mark',value:'unavailable'})}>Mark selected unavailable</button></div>
          <p className="muted">Unavailable is a manual restriction, separate from a miss. Clear cell removes it.</p>
          <dl className="debug"><dt>Remaining lengths</dt><dd>{d.remaining.join(', ') || 'None'}</dd><dt>Search</dt><dd>{result ? `${result.nodes.toLocaleString()} branches · ${Math.round(result.elapsedMs)} ms` : 'Pending'}</dd><dt>Worker round trip</dt><dd>{solver.roundTripMs===undefined?'Pending':`${Math.round(solver.roundTripMs)} ms including startup`}</dd><dt>Observed misses</dt><dd>{state.misses.map(c => coordinate(c, state.rules.size)).join(', ') || 'None'}</dd><dt>Deduced exclusions</dt><dd>{[...d.blocked].sort((a,b) => a-b).map(c => coordinate(c, state.rules.size)).join(', ') || 'None'}</dd></dl>
        </details>
        <p className="local-note">On your device. No account. No uploads.<br />Progress saves automatically in this browser.</p>
      </aside>
    </main>
    <footer className="footer">A companion for GamePigeon Sea Battle. Unaffiliated with GamePigeon.</footer>
  </div>;
}
