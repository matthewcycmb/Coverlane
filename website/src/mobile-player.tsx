import { useEffect, useRef, type ReactNode } from 'react';

// Only a downward drag from the top dismisses the sheet. Upward drags and a
// scrolled queue retain native scrolling; seeking and other controls keep taps.
export function MobilePlayer({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null), close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    const sheet = ref.current!;
    const previous = document.activeElement as HTMLElement | null;
    sheet.focus({ preventScroll: true });
    let start: { x: number; y: number } | null = null, distance = 0, dragging = false, closing = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reset = () => {
      start = null; distance = 0; dragging = false;
      sheet.style.transition = 'transform 180ms ease-out';
      sheet.style.transform = '';
    };
    const onStart = (event: TouchEvent) => {
      start = null;
      if (closing || event.touches.length !== 1 || sheet.scrollTop > 0 ||
        (event.target as Element).closest('button, a, input, select, textarea, [role=slider]')) return;
      start = { x: event.touches[0].clientX, y: event.touches[0].clientY };
    };
    const onMove = (event: TouchEvent) => {
      if (!start) return;
      if (event.touches.length !== 1) { reset(); return; }
      const dx = event.touches[0].clientX - start.x, dy = event.touches[0].clientY - start.y;
      if (!dragging) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
        if (dy <= 0 || dy < Math.abs(dx) * 1.2) { start = null; return; }
        dragging = true;
        sheet.style.animation = 'none';
        sheet.style.transition = 'none';
      }
      if (event.cancelable) event.preventDefault();
      distance = Math.max(0, dy);
      sheet.style.transform = `translate3d(0, ${distance}px, 0)`;
    };
    const onEnd = () => {
      if (!dragging || distance < Math.min(100, sheet.clientHeight * .15)) { reset(); return; }
      start = null; closing = true;
      const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180;
      sheet.style.transition = `transform ${duration}ms ease-out`;
      sheet.style.transform = `translate3d(0, ${sheet.clientHeight}px, 0)`;
      timer = setTimeout(() => close.current(), duration);
    };
    sheet.addEventListener('touchstart', onStart, { passive: true });
    sheet.addEventListener('touchmove', onMove, { passive: false });
    sheet.addEventListener('touchend', onEnd);
    sheet.addEventListener('touchcancel', reset);
    return () => {
      clearTimeout(timer);
      sheet.removeEventListener('touchstart', onStart);
      sheet.removeEventListener('touchmove', onMove);
      sheet.removeEventListener('touchend', onEnd);
      sheet.removeEventListener('touchcancel', reset);
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return <div ref={ref} className="mobile-playing" role="dialog" aria-label="Now playing" aria-modal="true" tabIndex={-1}
    onKeyDown={event => { if (event.key === 'Escape') onClose(); }}>{children}</div>;
}
