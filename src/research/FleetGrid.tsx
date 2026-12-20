import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Board } from '../components/Board';
import { newGame } from '../engine/types';
import { dragLine, type Placement } from './placement';

type Gesture = {
  id: number;
  start: number;
  x: number;
  y: number;
  active: boolean;
  left: number;
  top: number;
  dx: number;
  dy: number;
  width: number;
  height: number;
};
type Props = {
  ships: number[][];
  length: number;
  draft?: Placement;
  drag: boolean;
  select: (c: number) => void;
  drop: (p: Placement | string) => void;
};

export function FleetGrid({ ships, length, draft, drag, select, drop }: Props) {
  const grid = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const ignoreClick = useRef(false);
  const [moving, move] = useState<Placement>();
  function cancel() {
    if (gesture.current) ignoreClick.current = true;
    gesture.current = null;
    move(undefined);
  }
  useEffect(() => {
    window.addEventListener('blur', cancel);
    window.addEventListener('resize', cancel);
    document.addEventListener('visibilitychange', cancel);
    return () => {
      window.removeEventListener('blur', cancel);
      window.removeEventListener('resize', cancel);
      document.removeEventListener('visibilitychange', cancel);
    };
  }, []);
  useEffect(() => {
    const node = grid.current;
    if (!drag || !node) return;
    // On a quick swipe Chromium can otherwise consume the next tap to stop a fling.
    const stopFling = (e: TouchEvent) => {
      if (gesture.current && e.cancelable) e.preventDefault();
    };
    node.addEventListener('touchmove', stopFling, { passive: false });
    return () => node.removeEventListener('touchmove', stopFling);
  }, [drag]);
  function start(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0 || gesture.current) {
      cancel();
      return;
    }
    ignoreClick.current = false;
    const el = (e.target as HTMLElement).closest('button.cell');
    if (!el || !drag) return;
    el.setPointerCapture(e.pointerId);
    const box = (i: number) => e.currentTarget.querySelector('#own-' + i)!.getBoundingClientRect();
    const a = box(0);
    gesture.current = {
      id: e.pointerId,
      start: Number(el.id.slice(4)),
      x: e.clientX,
      y: e.clientY,
      active: false,
      left: a.left,
      top: a.top,
      dx: box(1).left - a.left,
      dy: box(10).top - a.top,
      width: a.width,
      height: a.height,
    };
  }
  function track(e: PointerEvent<HTMLDivElement>, ending = false) {
    const g = gesture.current;
    if (!g || e.pointerId !== g.id) return;
    if (!g.active) {
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 9) {
        if (ending) gesture.current = null;
        return;
      }
      g.active = true;
      ignoreClick.current = true;
    }
    const x = e.clientX - g.left,
      y = e.clientY - g.top;
    // Round relative to actual cell centers, including CSS gaps and fractional sizes.
    const col = Math.round((x - g.width / 2) / g.dx),
      row = Math.round((y - g.height / 2) / g.dy);
    const outside = x < 0 || y < 0 || x > 9 * g.dx + g.width || y > 9 * g.dy + g.height;
    if (outside) {
      if (ending) cancel();
      else move(undefined);
      return;
    }
    const line = dragLine(ships, g.start, row * 10 + col, length);
    if (ending) {
      gesture.current = null;
      move(undefined);
      drop(line);
    } else move(typeof line === 'string' ? undefined : line);
  }
  const preview = moving ?? draft;
  return (
    <div
      ref={grid}
      className={'fleet-grid' + (drag ? ' drag-on' : '')}
      onPointerDown={start}
      onPointerMove={(e) => track(e)}
      onPointerUp={(e) => track(e, true)}
      onPointerCancel={cancel}
      onLostPointerCapture={(e) => {
        if (gesture.current?.id === e.pointerId) cancel();
      }}
      onClickCapture={(e) => {
        if (ignoreClick.current && e.detail !== 0) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onContextMenu={(e) => {
        if (drag) {
          e.preventDefault();
          cancel();
        }
      }}
    >
      <Board
        own
        state={{ ...newGame(), sunk: ships.filter((_, i) => i !== preview?.edit) }}
        selected={preview?.anchor ?? null}
        sinkDraft={preview?.cells ?? null}
        heatmap={false}
        onSelect={select}
      />
    </div>
  );
}
