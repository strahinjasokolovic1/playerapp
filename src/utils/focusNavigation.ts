const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

type Direction = 'Up' | 'Down' | 'Left' | 'Right';

const isVisible = (element: HTMLElement) => {
  const style = window.getComputedStyle(element);
  const rect = element.getBoundingClientRect();
  return (
    style.visibility !== 'hidden' &&
    style.display !== 'none' &&
    rect.width > 0 &&
    rect.height > 0
  );
};

const getCenter = (rect: DOMRect) => ({
  x: rect.left + rect.width / 2,
  y: rect.top + rect.height / 2,
});

export const moveFocusInDirection = (direction: Direction) => {
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(isVisible);
  if (candidates.length === 0) return false;

  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const activeRect = active && isVisible(active) ? active.getBoundingClientRect() : null;
  const origin = activeRect
    ? getCenter(activeRect)
    : { x: window.innerWidth / 2, y: window.innerHeight / 2 };

  const scored = candidates
    .filter((candidate) => candidate !== active)
    .map((candidate) => {
      const rect = candidate.getBoundingClientRect();
      const center = getCenter(rect);
      const dx = center.x - origin.x;
      const dy = center.y - origin.y;

      let primary = 0;
      let secondary = 0;
      switch (direction) {
        case 'Up':
          primary = -dy;
          secondary = Math.abs(dx);
          break;
        case 'Down':
          primary = dy;
          secondary = Math.abs(dx);
          break;
        case 'Left':
          primary = -dx;
          secondary = Math.abs(dy);
          break;
        case 'Right':
          primary = dx;
          secondary = Math.abs(dy);
          break;
      }

      if (primary <= 0) return null;

      return {
        candidate,
        score: primary * 10 - secondary,
        distance: Math.hypot(dx, dy),
      };
    })
    .filter((value): value is { candidate: HTMLElement; score: number; distance: number } => value !== null)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.distance - b.distance;
    });

  const target = scored[0]?.candidate || candidates[0];
  if (!target) return false;

  target.focus();
  return true;
};
