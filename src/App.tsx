import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Board } from './components/Board';
import { CoordinatePicker } from './components/CoordinatePicker';
import { coordinate } from './engine/coordinates';
import { HeatmapKey, Recommendation } from './components/Recommendation';
import { cellScore, recordedShots, summarizeShots } from './state/shotSummary';
import { derive, initialHistory } from './engine/gameState';
import { isSize,rulesFor,sizes,type Size } from './engine/modes';
import type { Attempt } from './research/Review';
import { newGame } from './engine/types';
import { decodeSave, encodeSave, restore, saveKey, scoped } from './persistence/storage';
import { encodePreferences, PREFERENCES_KEY, restorePreferences, type Preferences } from './persistence/preferences';
import { current, matchReducer, startMatch } from './state/match';
import { PrivacyModal } from './research/Privacy';
import { MatchTools,type Props } from './research/MatchTools';
import { useSolver } from './state/useSolver';

function loadInitial(size:Size) {
  try { return restore(localStorage,size); }
  catch { return { source: null, history: initialHistory(newGame(rulesFor(size))), warning: 'Browser storage is unavailable. Export your game before closing this tab.', recovery: undefined }; }
}
function download(contents: string, name: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = name; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const modeKey='sea-battle-solver:board';
  const [size,setSize]=useState<Size>(()=>{
    try {const saved=Number(localStorage.getItem(modeKey));return isSize(saved)?saved:10;}
    catch {return 10;}
  });
  const receipts=useState<Attempt[]>([]);
  const [changed,markChanged]=useState(false);
  function choose(next:Size) {
    try {localStorage.setItem(modeKey,String(next));}catch { /* Session only. */ }
    markChanged(true);
    setSize(next);
  }
  return <Match key={size} size={size} choose={choose} changed={changed} receipts={receipts}/>;
}

function Match({size,choose,changed,receipts}:{
  size:Size; choose:(next:Size)=>void; changed:boolean; receipts:Props['receipts'];
}) {
  const storageKey=saveKey(size);
  const [initial] = useState(()=>loadInitial(size));
  const [session, dispatch] = useReducer(matchReducer, initial.history, startMatch);
  const {history,selected,draft,error,mode:sticky}=session;
  const [storageWarning, setStorageWarning] = useState(initial.warning ?? '');
  const [recovery, setRecovery] = useState(initial.recovery);
  const lastSave = useRef(initial.source);
  const [conflict, setConflict] = useState(false);
  const [saving, setSaving] = useState(initial.recovery===undefined);
  const [original]=useState(history);
  const [failed,setFailed]=useState(false);
  const unsaved=original!==history && (!saving || failed);
  const [newGameOpen, setNewGameOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const [initialPreferences]=useState(()=>restorePreferences(size));
  const [preferences,setPreferences]=useState(initialPreferences.values);
  const [preferencesWarning,setPreferencesWarning]=useState(initialPreferences.warning??'');
  const {heatmap,strategy,budget,theme}=preferences;
  const [largeControls,setLargeControls]=useState(false);
  const [hitContinues, setHitContinues] = useState(history.present.rules.hitContinues);
  const importInput = useRef<HTMLInputElement>(null);
  const state = history.present;
  const match=current(history);
  const d = useMemo(() => derive(state), [state]);
  const solver = useSolver(state, { strategy, maxNodes: budget, maxMs: budget > 8_000 ? 2500 : 700 });
  const result = solver.result;
  const shots = recordedShots(state);
  const displayResult = draft ? undefined : result;
  const summary = summarizeShots(state, d, displayResult);
  const selectedSunk = selected !== null && d.sunk.has(selected);
  const selectedOpen = selected !== null && d.available.includes(selected);
  const canSink = selectedOpen || (selected !== null && state.hits.includes(selected));

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(()=>{
    try {localStorage.setItem(scoped(PREFERENCES_KEY,size),encodePreferences(preferences));localStorage.setItem('sea-battle-solver:theme',JSON.stringify(theme));}
    catch {setPreferencesWarning('Preferences cannot be saved in this browser.');}
  },[preferences,size,theme]);
  useEffect(() => {
    if (!saving) return;
    // Keep a valid legacy save byte-for-byte until the first committed edit.
    const value = history===original && initial.source!==null && initial.recovery===undefined
      ? initial.source : encodeSave(history);
    const persist=()=>{
      try {
        const stored = localStorage.getItem(storageKey);
        if (stored !== lastSave.current && stored !== value) {
          setConflict(true);
          setSaving(false);
          return;
        }
        if (stored !== value) localStorage.setItem(storageKey, value);
        if(stored!==value && localStorage.getItem(storageKey)!==value)throw Error('Save verification failed');
        lastSave.current = value;
        setFailed(false);
      }
      catch { setFailed(true);setStorageWarning('Could not save in this browser. Export your game before switching boards or closing this tab.'); }
    };
    const onVisibility=()=>{if(document.visibilityState==='hidden') persist();};
    const onStorage = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) persist();
    };
    persist();
    window.addEventListener('storage',onStorage);
    window.addEventListener('pagehide',persist);
    document.addEventListener('visibilitychange',onVisibility);
    return ()=>{window.removeEventListener('storage',onStorage);window.removeEventListener('pagehide',persist);document.removeEventListener('visibilitychange',onVisibility);};
  }, [history, saving,original,initial,storageKey]);

  function preference<K extends keyof Preferences>(key:K,value:Preferences[K]) {
    setPreferences(current=>({...current,[key]:value}));
  }
  function keepThisTab() {
    try {
      lastSave.current = localStorage.getItem(storageKey);
      setConflict(false);
      setSaving(true);
    } catch { setStorageWarning('Storage unavailable. Export this game before closing.'); }
  }
  function startNewGame() {
    dispatch({type:'replace-match',state:newGame({ ...rulesFor(size), hitContinues })});
    setNewGameOpen(false); dispatch({type:'mode',value:'select'});
  }
  async function importSave(file?: File) {
    if (!file) return;
    try {
      if (file.size > 2_000_000) throw new Error('Import is limited to 2 MB.');
      const imported = decodeSave(await file.text(),size);
      // Import is itself one undoable transaction; never erase the current history.
      dispatch({type:'replace-match',state:imported.present,imported:current(startMatch(imported).history)});
      dispatch({type:'mode',value:'select'});
      setHitContinues(imported.present.rules.hitContinues);
    } catch (cause) { dispatch({type:'message',message:cause instanceof Error ? cause.message : 'Could not import this file.'}); }
    if (importInput.current) importInput.current.value = '';
  }
  const shotLabel = selected !== null ? `${coordinate(selected, state.rules.size)} selected`
    : sticky === 'select' ? 'Tap a square to record' : `Tap to mark a ${sticky}`;
  const selectionScore = selectedOpen && displayResult?.status === 'ready'
    ? cellScore(displayResult, selected) : undefined;
  const totalShips = state.rules.fleet.length;

  return <div className="app-shell">
    <header className="header">
      <div className="wordmark"><img className="brand-mark" src={import.meta.env.BASE_URL + 'icon.svg'} alt="" width="26" height="26" /><h1>Sea Battle <span>Solver</span></h1></div>
      <nav aria-label="Game controls">
        <button onClick={() => (d.observed.size || match.side.ships.length || match.side.opponent!==null || match.outcome || draft) ? setNewGameOpen(true) : startNewGame()}>New game</button>
        <button aria-expanded={settings} onClick={() => setSettings(!settings)}>Settings</button>
      </nav>
    </header>

    {conflict && <section className="notice" role="alert">
      <p>The saved game changed in another tab. Saving here is paused. Export this board before reloading if you need both.</p>
      <div className="button-row">
        <button onClick={() => download(encodeSave(history), 'sea-battle-save.json')}>Export this board</button>
        <button onClick={() => window.location.reload()}>Load saved game</button>
        <button onClick={keepThisTab}>Overwrite saved game</button>
      </div>
    </section>}
    {storageWarning && <section className="notice" role="alert"><p>{storageWarning}</p>
      {recovery!==undefined && <div className="button-row"><button onClick={() => download(recovery, 'sea-battle-recovery.json')}>Export original save</button><button onClick={() => { setSaving(!conflict); setRecovery(undefined); setStorageWarning(''); }}>Use this new save</button></div>}
    </section>}
    {preferencesWarning && <p className="notice" role="status">{preferencesWarning}</p>}

    {newGameOpen && <section className="notice" role="dialog" aria-label="Start a new game" aria-modal="false">
      <p>Start a fresh {size} × {size} game? Your current game will remain available with Undo.</p>
      <div className="button-row"><button className="primary" onClick={startNewGame}>Start new game</button><button onClick={() => setNewGameOpen(false)}>Cancel</button></div>
    </section>}

    {settings && <section className="settings" aria-label="Settings">
      <h2>Preferences</h2>
      <div className="settings-grid">
        <label>Appearance<select value={theme} onChange={e => preference('theme',e.target.value as Preferences['theme'])}><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
        <label>Strategy<select value={strategy} onChange={e => preference('strategy',e.target.value as Preferences['strategy'])}><option value="hit">Hit search</option><option value="information">Information gain</option></select></label>
        <label>Search budget<select value={budget} onChange={e => preference('budget',Number(e.target.value) as Preferences['budget'])}><option value={8000}>Standard · 8,000 nodes</option><option value={80000}>Deeper · 80,000 nodes</option></select></label>
        <label>Turns in new games<select value={String(hitContinues)} onChange={e => setHitContinues(e.target.value === 'true')}><option value="true">Hit continues</option><option value="false">One shot per turn</option></select></label>
      </div>
      <p className="muted">Standard allows about 0.7 seconds for search. Deeper allows 2.5 seconds and can finish counting more positions. Actual times vary. Standard Hit search can use sampled fleets to balance early searches between the edges and interior. Information gain uses exact miss, hit and sink outcomes when possible and falls back to placement scores. Neither strategy optimizes total shots.</p>
      <p className="muted">Export game saves both boards, notes and undo history, including earlier matches. Keep the file private.</p>
      <div className="button-row"><button onClick={() => download(encodeSave(history), 'sea-battle-save.json')}>Export game</button><button onClick={() => importInput.current?.click()}>Import game</button></div>
      <input type="file" ref={importInput} accept=".json,application/json" hidden onChange={e => void importSave(e.target.files?.[0])} />
    </section>}

    <main>
      <section className="play-area" aria-label="Game board and shot entry">
        <div className="size-row" role="group" aria-label="Board size">
          <span>Board size</span>
          {sizes.map(n=><button key={n} aria-pressed={size===n} autoFocus={changed&&size===n}
            disabled={!!draft||conflict} onClick={()=>{
              if(n!==size && (!unsaved || window.confirm('This game is not saved. Switching boards will lose your changes. Continue?')))choose(n);
            }}>{n}×{n}</button>)}
        </div>
        <Recommendation result={result} summary={summary} pending={solver.pending} size={state.rules.size}
          shots={shots} misses={state.misses.length} drafting={draft !== null}
          onSelect={cell => dispatch({type:'select',cell,selectionOnly:true})} />

        <Board state={state} selected={selected} onSelect={cell=>dispatch({type:'select',cell})}
          sinkDraft={draft} result={summary ? displayResult : undefined} heatmap={heatmap} alternatives={summary?.alternatives} />

        <section className="shot-controls" aria-label="Shot controls">
          <div className="selection-row">
            <div>
              <strong role="status" aria-label="Selected coordinate">{draft ? `Ship · ${draft.length} segment${draft.length === 1 ? '' : 's'}` : shotLabel}</strong>
              {selectionScore && <span className="selected-score">{selectionScore}</span>}
            </div>
            <div className="history-controls"><button aria-label="Undo" disabled={!history.past.length} onClick={() => dispatch({type:'undo'})}>Undo</button><button aria-label="Redo" disabled={!history.future.length} onClick={() => dispatch({type:'redo'})}>Redo</button></div>
          </div>
          {largeControls && <CoordinatePicker size={state.rules.size} row={session.row} column={session.column} onAim={(axis,value)=>dispatch({type:'aim',axis,value})}/>}
          {draft ? <>
            <p className="muted">Tap squares to adjust the ship. Confirm only when it sinks.</p>
            <p className="draft-coordinates">{[...draft].sort((a,b) => a-b).map(c => coordinate(c, state.rules.size)).join(' · ') || 'No segments selected'}</p>
            {largeControls && <button disabled={selected===null} onClick={()=>dispatch({type:'toggle-segment'})}>{selected===null ? 'Select a segment' : `${draft.includes(selected)?'Remove':'Add'} ${coordinate(selected,state.rules.size)} ${draft.includes(selected)?'from':'to'} ship`}</button>}
            <div className="button-row"><button className="primary" disabled={!draft.length} onClick={() => dispatch({type:'confirm-sink'})}>Confirm sunk ({draft.length})</button><button onClick={() => dispatch({type:'cancel-sink'})}>Cancel sink</button></div>
          </> : <>
            <div className="shot-buttons">
              <button disabled={selected === null || selectedSunk} onClick={() => dispatch({type:'mark',value:'miss'})}><span aria-hidden="true">×</span> Miss</button>
              <button disabled={selected === null || selectedSunk} onClick={() => dispatch({type:'mark',value:'hit'})}><span aria-hidden="true">+</span> Hit</button>
              <button className="primary" disabled={!canSink} onClick={() => dispatch({type:'start-sink'})}>Sink ship</button>
            </div>
            {shots===0 && size===10 && <p className="opening">
              <strong>Know their habits?</strong> Try picking your first 10–15 shots yourself, then follow suggestions. Record every result. Unsure? Use the solver from shot one.
            </p>}
            <div className="modes" role="group" aria-label="Tap mode">
              {(['select','miss','hit'] as const).map(value =>
                <button key={value} aria-pressed={sticky===value} onClick={()=>{
                  dispatch({type:'mode',value});
                  if(value!=='select') setLargeControls(false);
                }}>{value==='select' ? 'Select' : `Quick ${value}`}</button>
              )}
            </div>
          </>}
          {error && <p className="notice" role="alert">{error}</p>}
          {solver.error && <p className="notice" role="alert">{solver.error}</p>}
          {!draft && result && (result.status === 'impossible' || result.status === 'unresolved') &&
            <p className="notice" role="alert">{result.explanation}</p>}
        </section>
        <div className="board-footer">
          <button className="large-controls-toggle" aria-expanded={largeControls} onClick={()=>{setLargeControls(!largeControls);dispatch({type:'mode',value:'select'});}}>Large controls</button>
          <label className="check"><input type="checkbox" checked={heatmap} onChange={e => preference('heatmap',e.target.checked)} /> Heatmap</label>
          {selectedSunk ? <button disabled={!!draft} onClick={() => dispatch({type:'reopen'})}>Reopen ship</button>
            : <button disabled={!!draft || selected===null || !d.observed.has(selected)} onClick={() => dispatch({type:'mark',value:'clear'})}>Clear cell</button>}
        </div>
        {heatmap && <HeatmapKey result={displayResult} />}
        <div className="legend" role="group" aria-label="Board legend">
          <span>× Miss</span><span>+ Hit</span><span>■ Sunk</span><span>· Blocked</span><span>□ Suggested</span>
          {!!summary?.alternatives.size && <span>○ {result?.strategyUsed==='information' ? 'Tied on information' : 'Equally likely'}</span>}
        </div>
      </section>

      <aside className="sidebar">
        <p className="progress">{shots} {shots===1?'shot':'shots'} recorded · {d.remaining.length} {d.remaining.length===1?'ship':'ships'} left{state.hits.length > 0 && ' · Targeting hits'}</p>
        <MatchTools receipts={receipts} key={match.match} match={match} board={state} dispatch={dispatch}
          disabled={!!draft||conflict||recovery!==undefined} strategy={strategy} budget={budget}
          exportGame={()=>download(encodeSave(history),'sea-battle-save.json')} />
        <section className="fleet" aria-label="Remaining fleet"><div className="section-heading"><h2>Remaining fleet</h2><span>{state.sunk.length} / {totalShips} sunk</span></div>
          {[...new Set(state.rules.fleet)].sort((a,b) => b-a).map(length => {
            const total = state.rules.fleet.filter(n => n === length).length;
            const left = d.remaining.filter(n => n === length).length;
            return <div className="fleet-row" key={length}><span className="ship-shape" aria-hidden="true">{'■'.repeat(length)}</span><span>{length}-cell</span><strong aria-label={`${length}-cell ships remaining: ${left}`}>{left}<span className="muted"> / {total}</span></strong></div>;
          })}
          {state.sunk.length > 0 && <details><summary>Sunk ships</summary><ul className="sunk-list">{state.sunk.map(ship => <li key={ship[0]}>{ship.map(c => coordinate(c, state.rules.size)).join(' · ')}</li>)}</ul></details>}
        </section>

        {(draft || solver.pending || result?.status==='ready' || result?.status==='complete') && <section className="reasoning"><h2>{draft ? 'Check the ship' : result?.status==='ready' ? 'Why this shot?' : 'Fleet check'}</h2>
          {draft ? <p>Confirm every segment to update the remaining fleet.</p> : <>
            {result?.strategyRequested==='information' && result.fallbackReason==='search-budget' && <p>Information gain unavailable within search budget. Using legal-placement heuristic.</p>}
            {solver.pending && <p>Checking your observations against the remaining fleet…</p>}
            {result && (result.status==='ready' || result.status==='complete') && <p>{result.explanation}</p>}
            {result?.certification==='recommendation-only' && !result.balanced && <p>Only the suggestion is checked against a complete legal fleet. Equal scores can include impossible shots.</p>}
            {summary?.singleton && summary.peers.length>1 && <p>One single-cell boat remains. Each open square has the same chance under the uniform model. Use their habits to break the tie.</p>}
            {summary?.forced && <p>Every legal fleet contains the suggested square, assuming the rules and recorded results are correct.</p>}
          </>}
          {!draft && result?.configurations != null && <p className="muted">{result.configurations.toLocaleString()} legal configuration{result.configurations === 1 ? '' : 's'} fully enumerated.</p>}
        </section>}
        <details className="advanced"><summary>Game details & corrections</summary>
          <p>{state.rules.noTouch ? 'Ships cannot touch, including diagonally.' : 'Ships may touch but cannot overlap.'} {state.rules.hitContinues ? 'A hit continues the turn. A miss ends it.' : 'Each shot ends the turn.'}</p>
          <p>Hit means the ship is still afloat. To record a final hit, use Sink ship and confirm every segment. To fix a sink, select it and choose Reopen ship.</p>
          <p>The rules follow community reports. Check them against your current game.</p>
          <div className="button-row"><button disabled={!!draft || !selectedOpen} onClick={() => dispatch({type:'mark',value:'unavailable'})}>Mark selected unavailable</button></div>
          <p className="muted">Unavailable is a manual restriction, separate from a miss. Clear cell removes it.</p>
          <dl className="debug"><dt>Remaining lengths</dt><dd>{d.remaining.join(', ') || 'None'}</dd><dt>Search</dt><dd>{result ? `${result.nodes.toLocaleString()} branches · ${Math.round(result.elapsedMs)} ms` : 'Pending'}</dd><dt>Worker round trip</dt><dd>{solver.roundTripMs===undefined?'Pending':`${Math.round(solver.roundTripMs)} ms including startup`}</dd><dt>Observed misses</dt><dd>{state.misses.map(c => coordinate(c, state.rules.size)).join(', ') || 'None'}</dd><dt>Deduced exclusions</dt><dd>{[...d.blocked].sort((a,b) => a-b).map(c => coordinate(c, state.rules.size)).join(', ') || 'None'}</dd></dl>
        </details>
        <p className="local-note">Local by default. No automatic sharing.<br />{saving && !storageWarning ? 'Progress saves in this browser.' : 'Export to keep this board.'}</p>
      </aside>
    </main>
    <PrivacyModal />
  </div>;
}
