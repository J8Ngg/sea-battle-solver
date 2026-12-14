import { commit, connectedHits, derive, redo, undo, type Action, type History } from '../engine/gameState';

export type TapMode = 'select' | 'miss' | 'hit';
export interface GameSession {
  history: History;
  selected: number | null;
  draft: number[] | null;
  error: string;
  mode: TapMode;
  row: number | null;
  column: number | null;
}
export const startSession = (history: History): GameSession => ({history,selected:null,draft:null,error:'',mode:'select',row:null,column:null});
type SessionAction =
  | {type:'select'; cell:number; selectionOnly?:boolean}
  | {type:'aim'; axis:'row'|'column'; value:number}
  | {type:'mode'; value:TapMode}
  | {type:'message'; message:string}
  | {type:'commit'; action:Action; keepSelection?:boolean}
  | {type:'mark'; value:'hit'|'miss'|'clear'|'unavailable'}
  | {type:'undo'|'redo'|'start-sink'|'confirm-sink'|'cancel-sink'|'toggle-segment'|'reopen'|'deselect'};

function commitSession(session: GameSession, action: Action, keepSelection = false): GameSession {
  try {
    const history=commit(session.history,action);
    return {...session,history,error:'',draft:null,...(keepSelection ? {} : {selected:null,row:null,column:null})};
  } catch (error) {
    return {...session,error:error instanceof Error ? error.message : 'Could not record that result.'};
  }
}

/** Pure queued transitions: validation, draft edits, quick-entry guards, and history
 * all read the same latest snapshot. No side effects inside React state updaters. */
export function gameSession(session: GameSession, action: SessionAction): GameSession {
  const state=session.history.present;
  switch(action.type) {
    case 'message': return {...session,error:action.message};
    case 'mode': return {
      ...session, mode:action.value, error:'',
      ...(action.value === 'select' ? {} : {selected:null,row:null,column:null}),
    };
    case 'commit': return commitSession(session,action.action,action.keepSelection);
    case 'undo':
    case 'redo': return {...startSession(action.type==='undo' ? undo(session.history) : redo(session.history)),mode:session.mode};
    case 'deselect': return {...session,selected:null,row:null,column:null,error:''};
    case 'aim': {
      const next={...session,[action.axis]:action.value,mode:'select' as const,error:''};
      next.selected=next.row===null || next.column===null ? null : next.row*state.rules.size+next.column;
      return next;
    }
    case 'select': {
      const next={...session,selected:action.cell,row:Math.floor(action.cell/state.rules.size),column:action.cell%state.rules.size,error:''};
      if(action.selectionOnly) return {...next,mode:'select'};
      if(session.draft) return {...next,draft:session.draft.includes(action.cell) ? session.draft.filter(c=>c!==action.cell) : [...session.draft,action.cell]};
      if(session.mode==='select') return next;
      const d=derive(state);
      if(d.observed.has(action.cell) || d.blocked.has(action.cell)) return {...session,error:'Quick entry only changes unknown cells. Choose Select to make corrections.'};
      return commitSession(session,{type:'mark',cell:action.cell,value:session.mode});
    }
    case 'mark': return session.selected===null || session.draft || session.mode!=='select' ? session : commitSession(session,{type:'mark',cell:session.selected,value:action.value},action.value==='clear');
    case 'reopen': return session.selected===null || session.draft || session.mode!=='select' ? session : commitSession(session,{type:'reopen',cell:session.selected},true);
    case 'start-sink': return session.selected===null || session.draft || session.mode!=='select' ? session : {...session,draft:connectedHits(state,session.selected),error:''};
    case 'confirm-sink': return session.draft ? commitSession(session,{type:'sink',cells:session.draft}) : session;
    case 'toggle-segment': return session.draft && session.selected!==null ? gameSession(session,{type:'select',cell:session.selected}) : session;
    case 'cancel-sink': return {...session,draft:null,error:''};
  }
}
