export type TouchPoint = { identifier: number; pageX: number; pageY: number };
export function createCreatorHold(reveal: () => void, schedule = setTimeout, unschedule = clearTimeout) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let origin: TouchPoint[] = []; let fired = false; let cancelled = false;
  const clear = () => { if (timer !== null) unschedule(timer); timer = null; };
  const cancel = () => { clear(); cancelled = true; };
  const reset = () => { clear(); origin = []; fired = false; cancelled = false; };
  const update = (touches: readonly TouchPoint[]) => {
    if (touches.length === 0) { reset(); return; }
    if (touches.length !== 2) { cancel(); return; }
    if (fired || cancelled) return;
    if (!origin.length) {
      origin = touches.map(t => ({ ...t }));
      timer = schedule(() => { timer = null; if (!cancelled) { fired = true; reveal(); } }, 3000);
      return;
    }
    if (touches.some(t => { const start = origin.find(p => p.identifier === t.identifier); return !start || Math.hypot(t.pageX - start.pageX, t.pageY - start.pageY) > 18; })) cancel();
  };
  return { begin: (touches: readonly TouchPoint[]) => { reset(); update(touches); }, update, cancel, reset };
}
