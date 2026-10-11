import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import App from './App';
import { initialHistory } from './engine/gameState';
import { newGame } from './engine/types';
import { encodeSave, SAVE_KEY } from './persistence/storage';
import { encodePreferences,PREFERENCES_KEY } from './persistence/preferences';

vi.mock('./state/useSolver', () => ({useSolver:()=>({pending:false})}));
beforeEach(()=>localStorage.clear());

it('records misses and connected sinks, derives restrictions, and supports undo/redo', () => {
  render(<App/>);
  fireEvent.click(screen.getByRole('button',{name:'A1 unknown'}));
  fireEvent.click(screen.getByRole('button',{name:'Miss'}));
  expect(screen.getByRole('button',{name:'A1 miss'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'H6 unknown'}));
  fireEvent.click(screen.getByRole('button',{name:'Hit'}));
  fireEvent.click(screen.getByRole('button',{name:'H7 unknown'}));
  fireEvent.click(screen.getByRole('button',{name:'Sink ship'}));
  expect(screen.getByRole('button',{name:'Confirm sunk (2)'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Confirm sunk (2)'}));
  expect(screen.getByRole('button',{name:'G5 blocked'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Undo'}));
  expect(screen.getByRole('button',{name:'H6 hit'})).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'G5 unknown'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Redo'}));
  expect(screen.getByRole('button',{name:'H7 sunk'})).toBeInTheDocument();
});
it('shows a precise conflict instead of overwriting a neighboring sink', () => {
  const h = initialHistory(); h.present.sunk=[[14]]; localStorage.setItem(SAVE_KEY,encodeSave(h));
  render(<App/>);
  fireEvent.click(screen.getByRole('button',{name:'C6 blocked'}));
  fireEvent.click(screen.getByRole('button',{name:'Hit'}));
  expect(screen.getByRole('alert')).toHaveTextContent(/C6.*B5/);
  expect(screen.getByRole('button',{name:'B5 sunk'})).toBeInTheDocument();
});
it('restores progress and supports a one-cell sink confirmation', () => {
  const h = initialHistory(newGame({size:3,fleet:[1],noTouch:true,hitContinues:true}));
  h.present.misses=[0]; localStorage.setItem(SAVE_KEY,encodeSave(h));
  render(<App/>);
  expect(screen.getByRole('button',{name:'A1 miss'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'B2 unknown'}));
  fireEvent.click(screen.getByRole('button',{name:'Sink ship'}));
  fireEvent.click(screen.getByRole('button',{name:'Confirm sunk (1)'}));
  expect(screen.getByRole('button',{name:'B2 sunk'})).toBeInTheDocument();
});
it('keeps the original corrupted save untouched until recovery is acknowledged', () => {
  localStorage.setItem(SAVE_KEY,'broken'); render(<App/>);
  expect(screen.getByRole('alert')).toHaveTextContent(/Could not restore/);
  expect(localStorage.getItem(SAVE_KEY)).toBe('broken');
});
it('keeps every shot and undo step when quick-entry events are batched', () => {
  render(<App/>);
  fireEvent.change(screen.getByLabelText('Tap mode'),{target:{value:'miss'}});
  const cells=['A1','A2','A3'].map(c=>screen.getByRole('button',{name:`${c} unknown`}));
  act(()=>cells.forEach(cell=>cell.click()));
  for (const c of ['A1','A2','A3']) expect(screen.getByRole('button',{name:`${c} miss`})).toBeInTheDocument();
  const back=screen.getByRole('button',{name:'Undo'});
  act(()=>{back.click();back.click();});
  expect(screen.getByRole('button',{name:'A1 miss'})).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'A2 unknown'})).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'A3 unknown'})).toBeInTheDocument();
});
it('restores and persists preferences independently of game history',()=>{
  localStorage.setItem(PREFERENCES_KEY,encodePreferences({strategy:'information',budget:80000,theme:'dark',heatmap:true}));
  const {unmount}=render(<App/>);
  expect(screen.getByLabelText('Heatmap')).toBeChecked();
  fireEvent.click(screen.getByRole('button',{name:'Settings'}));
  expect(screen.getByLabelText('Strategy')).toHaveValue('information');
  expect(screen.getByLabelText('Search budget')).toHaveValue('80000');
  expect(screen.getByLabelText('Appearance')).toHaveValue('dark');
  fireEvent.change(screen.getByLabelText('Appearance'),{target:{value:'light'}});
  unmount();render(<App/>);
  expect(document.documentElement.dataset.theme).toBe('light');
});
it('large controls can correct selection before recording and do not change the old square',()=>{
  render(<App/>);
  fireEvent.click(screen.getByRole('button',{name:'Large controls'}));
  fireEvent.click(screen.getByRole('button',{name:'Row H'}));
  expect(screen.getByRole('button',{name:'Miss'})).toBeDisabled();
  fireEvent.click(screen.getByRole('button',{name:'Column 4'}));
  expect(screen.getByRole('status',{name:'Selected coordinate'})).toHaveTextContent('H4 selected');
  fireEvent.click(screen.getByRole('button',{name:'Column 5'}));
  fireEvent.click(screen.getByRole('button',{name:'Miss'}));
  expect(screen.getByRole('button',{name:'H5 miss'})).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'H4 unknown'})).toBeInTheDocument();
});
