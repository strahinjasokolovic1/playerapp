const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

type Direction = 'Up' | 'Down' | 'Left' | 'Right';
type ZoneName =
  | 'sidebar'
  | 'header-controls'
  | 'categories'
  | 'pagination'
  | 'live-grid'
  | 'movie-grid'
  | 'series-grid'
  | 'live-list'
  | 'season-tabs'
  | 'episode-list'
  | 'movie-modal'
  | 'series-modal'
  | 'player-controls'
  | 'unknown';

const isVisible = (element: HTMLElement) => {
  const style = window.getComputedStyle(element);
  const rect = element.getBoundingClientRect();
  const alwaysFocus = element.dataset.tvAlwaysFocus === 'true';
  return (
    style.visibility !== 'hidden' &&
    style.display !== 'none' &&
    (alwaysFocus || style.pointerEvents !== 'none') &&
    rect.width > 0 &&
    rect.height > 0
  );
};

const getCenter = (rect: DOMRect) => ({
  x: rect.left + rect.width / 2,
  y: rect.top + rect.height / 2,
});

const getOverlap = (aStart: number, aEnd: number, bStart: number, bEnd: number) =>
  Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart));

const getDirectionalMetrics = (activeRect: DOMRect, candidateRect: DOMRect, direction: Direction) => {
  const activeCenter = getCenter(activeRect);
  const candidateCenter = getCenter(candidateRect);

  switch (direction) {
    case 'Up':
      return {
        isAhead: candidateCenter.y < activeCenter.y - 10,
        primaryGap: Math.max(0, activeRect.top - candidateRect.bottom),
        secondaryGap: Math.abs(candidateCenter.x - activeCenter.x),
        beamOverlap: getOverlap(activeRect.left, activeRect.right, candidateRect.left, candidateRect.right),
      };
    case 'Down':
      return {
        isAhead: candidateCenter.y > activeCenter.y + 10,
        primaryGap: Math.max(0, candidateRect.top - activeRect.bottom),
        secondaryGap: Math.abs(candidateCenter.x - activeCenter.x),
        beamOverlap: getOverlap(activeRect.left, activeRect.right, candidateRect.left, candidateRect.right),
      };
    case 'Left':
      return {
        isAhead: candidateCenter.x < activeCenter.x - 10,
        primaryGap: Math.max(0, activeRect.left - candidateRect.right),
        secondaryGap: Math.abs(candidateCenter.y - activeCenter.y),
        beamOverlap: getOverlap(activeRect.top, activeRect.bottom, candidateRect.top, candidateRect.bottom),
      };
    case 'Right':
      return {
        isAhead: candidateCenter.x > activeCenter.x + 10,
        primaryGap: Math.max(0, candidateRect.left - activeRect.right),
        secondaryGap: Math.abs(candidateCenter.y - activeCenter.y),
        beamOverlap: getOverlap(activeRect.top, activeRect.bottom, candidateRect.top, candidateRect.bottom),
      };
  }
};

const shouldSkipForTvNavigation = (element: HTMLElement) => element.dataset.tvSkip === 'true';
const getZone = (element: HTMLElement | null): ZoneName => {
  const zone = element?.dataset.tvZone as string | undefined;
  if (zone === 'episode-list') return 'episode-list';
  return (zone as ZoneName | undefined) || 'unknown';
};
const isDocumentShell = (element: HTMLElement | null) =>
  element === document.body || element === document.documentElement;

const clearTvFocusMarkers = () => {
  document.querySelectorAll<HTMLElement>('[data-tv-focused="true"]').forEach((element) => {
    delete element.dataset.tvFocused;
  });
};

export const applyTvFocus = (target: HTMLElement) => {
  clearTvFocusMarkers();
  target.dataset.tvFocused = 'true';
  target.focus({ preventScroll: true });
  target.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  return true;
};

const getActiveOverlay = () =>
  document.querySelector<HTMLElement>('[data-player-root="true"]') ||
  document.querySelector<HTMLElement>('[data-tv-overlay="true"]');

const getFocusableCandidates = () => {
  const overlay = getActiveOverlay();
  return Array.from(document.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((element) => {
    if (!isVisible(element) || shouldSkipForTvNavigation(element)) return false;
    if (overlay && !overlay.contains(element)) return false;
    return true;
  });
};

export const ensureFocusableInContext = () => {
  const overlay = getActiveOverlay();
  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const activeIsUsable =
    active &&
    !isDocumentShell(active) &&
    isVisible(active) &&
    !shouldSkipForTvNavigation(active) &&
    (!overlay || overlay.contains(active));
  if (activeIsUsable) {
    return true;
  }

  const candidates = getFocusableCandidates();
  const preferred =
    candidates.find((candidate) => candidate.dataset.tvModalClose === 'true') ||
    candidates.find((candidate) => candidate.dataset.tvInitialFocus === 'true') ||
    candidates.find((candidate) => candidate.dataset.tvAutofocus === 'true') ||
    candidates.find((candidate) => candidate.dataset.tvPrimary === 'true') ||
    candidates[0];

  if (!preferred) return false;
  return applyTvFocus(preferred);
};

const triggerPaginationAdvance = (zone: ZoneName) => {
  if (!['live-grid', 'movie-grid', 'series-grid', 'live-list'].includes(zone)) {
    return false;
  }

  const nextButton = document.querySelector<HTMLElement>('[data-tv-pagination-next="true"]:not([disabled])');
  if (!nextButton || !isVisible(nextButton)) return false;

  nextButton.click();
  window.setTimeout(() => {
    const freshCandidates = getFocusableCandidates();
    const sameZoneTarget =
      freshCandidates.find((candidate) => getZone(candidate) === zone && candidate.dataset.tvPageEntry === 'true') ||
      freshCandidates.find((candidate) => getZone(candidate) === zone);

    if (sameZoneTarget) {
      applyTvFocus(sameZoneTarget);
      return;
    }

    ensureFocusableInContext();
  }, 80);

  return true;
};

const getSortedZoneCandidates = (zone: ZoneName, candidates: HTMLElement[]) => {
  const zoneCandidates = candidates.filter((candidate) => getZone(candidate) === zone);
  return zoneCandidates.sort((a, b) => {
    const aRect = a.getBoundingClientRect();
    const bRect = b.getBoundingClientRect();
    const topDelta = aRect.top - bRect.top;
    if (Math.abs(topDelta) > 8) return topDelta;
    return aRect.left - bRect.left;
  });
};

const moveWithinLinearZone = (
  active: HTMLElement,
  direction: Direction,
  zone: ZoneName,
  candidates: HTMLElement[]
) => {
  const verticalZones: ZoneName[] = ['sidebar', 'episode-list'];
  const horizontalZones: ZoneName[] = [
    'categories',
    'pagination',
    'season-tabs',
    'header-controls',
    'player-controls',
  ];

  const isVertical = verticalZones.includes(zone);
  const isHorizontal = horizontalZones.includes(zone);

  if ((isVertical && !['Up', 'Down'].includes(direction)) || (isHorizontal && !['Left', 'Right'].includes(direction))) {
    return false;
  }

  const zoneCandidates = getSortedZoneCandidates(zone, candidates);
  if (zoneCandidates.length <= 1) return false;

  const currentIndex = zoneCandidates.findIndex((candidate) => candidate === active);
  if (currentIndex === -1) return false;

  const delta = direction === 'Up' || direction === 'Left' ? -1 : 1;
  const nextTarget = zoneCandidates[currentIndex + delta];
  if (!nextTarget) return false;

  return applyTvFocus(nextTarget);
};

const zoneDirectionFallbacks: Partial<Record<ZoneName, Partial<Record<Direction, ZoneName[]>>>> = {
  sidebar: {
    Right: ['categories', 'pagination', 'header-controls', 'live-grid', 'movie-grid', 'series-grid', 'live-list', 'episode-list'],
  },
  'header-controls': {
    Left: ['sidebar'],
    Down: ['categories', 'pagination', 'live-grid', 'movie-grid', 'series-grid', 'live-list'],
  },
  categories: {
    Left: ['sidebar'],
    Up: ['header-controls'],
    Down: ['pagination', 'live-grid', 'movie-grid', 'series-grid', 'live-list', 'episode-list'],
  },
  pagination: {
    Left: ['sidebar'],
    Up: ['categories', 'header-controls'],
    Down: ['live-grid', 'movie-grid', 'series-grid', 'live-list', 'episode-list'],
  },
  'live-grid': {
    Left: ['sidebar'],
    Up: ['pagination', 'categories', 'header-controls'],
  },
  'movie-grid': {
    Left: ['sidebar'],
    Up: ['pagination', 'categories', 'header-controls'],
  },
  'series-grid': {
    Left: ['sidebar'],
    Up: ['pagination', 'categories', 'header-controls'],
  },
  'live-list': {
    Left: ['sidebar'],
    Up: ['pagination', 'categories', 'header-controls'],
  },
  'season-tabs': {
    Left: ['series-modal'],
    Up: ['series-modal'],
    Down: ['episode-list'],
  },
  'episode-list': {
    Left: ['season-tabs', 'series-modal'],
    Up: ['season-tabs', 'series-modal'],
  },
  'movie-modal': {
    Up: ['movie-modal'],
    Left: ['movie-modal'],
    Right: ['movie-modal'],
    Down: ['movie-modal'],
  },
  'series-modal': {
    Up: ['series-modal'],
    Left: ['series-modal'],
    Right: ['series-modal'],
    Down: ['season-tabs', 'episode-list', 'series-modal'],
  },
  'player-controls': {
    Left: ['player-controls'],
    Right: ['player-controls'],
    Up: ['player-controls'],
    Down: ['player-controls'],
  },
};

const GRID_ZONES: ZoneName[] = ['live-grid', 'movie-grid', 'series-grid'];

const wrapToNextGridRow = (
  active: HTMLElement,
  direction: Direction,
  zone: ZoneName,
  candidates: HTMLElement[]
) => {
  if (!GRID_ZONES.includes(zone) || (direction !== 'Left' && direction !== 'Right')) return false;

  const activeRect = active.getBoundingClientRect();
  const sameZone = candidates.filter((candidate) => candidate !== active && getZone(candidate) === zone);
  const nextRow = sameZone.filter((candidate) => {
    const rect = candidate.getBoundingClientRect();
    if (direction === 'Right') return rect.top > activeRect.top + 24;
    return rect.bottom < activeRect.bottom - 24;
  });
  if (nextRow.length === 0) return false;

  nextRow.sort((a, b) => {
    const aRect = a.getBoundingClientRect();
    const bRect = b.getBoundingClientRect();
    const rowDelta = direction === 'Right' ? aRect.top - bRect.top : bRect.top - aRect.top;
    if (Math.abs(rowDelta) > 12) return rowDelta;
    return direction === 'Right' ? aRect.left - bRect.left : bRect.left - aRect.left;
  });

  return applyTvFocus(nextRow[0]);
};

const focusFirstInZones = (zones: ZoneName[], candidates: HTMLElement[], activeRect: DOMRect | null) => {
  for (const zone of zones) {
    const zoneCandidates = candidates.filter((candidate) => getZone(candidate) === zone);
    if (zoneCandidates.length === 0) continue;

    const sortedCandidates = activeRect
      ? zoneCandidates
          .map((candidate) => {
            const rect = candidate.getBoundingClientRect();
            const center = getCenter(rect);
            const activeCenter = getCenter(activeRect);
            return {
              candidate,
              distance: Math.hypot(center.x - activeCenter.x, center.y - activeCenter.y),
            };
          })
          .sort((a, b) => a.distance - b.distance)
          .map((entry) => entry.candidate)
      : zoneCandidates;

    const target =
      sortedCandidates.find((candidate) => candidate.dataset.tvAutofocus === 'true') ||
      sortedCandidates.find((candidate) => candidate.dataset.tvPrimary === 'true') ||
      sortedCandidates[0];

    if (target) {
      return applyTvFocus(target);
    }
  }

  return false;
};

export const moveFocusInDirection = (direction: Direction) => {
  const candidates = getFocusableCandidates();
  if (candidates.length === 0) return false;

  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const activeRect =
    active && !isDocumentShell(active) && isVisible(active) && !shouldSkipForTvNavigation(active)
      ? active.getBoundingClientRect()
      : null;

  if (!activeRect) {
    return ensureFocusableInContext();
  }

  const activeZone = getZone(active);
  if (moveWithinLinearZone(active, direction, activeZone, candidates)) {
    return true;
  }

  const linearFallbacks = zoneDirectionFallbacks[activeZone]?.[direction];
  const linearVertical = ['sidebar', 'episode-list'].includes(activeZone);
  const linearHorizontal = ['categories', 'pagination', 'season-tabs', 'header-controls', 'player-controls'].includes(
    activeZone
  );
  const leftLinearAxis =
    (linearHorizontal && (direction === 'Up' || direction === 'Down')) ||
    (linearVertical && (direction === 'Left' || direction === 'Right'));
  if (leftLinearAxis && linearFallbacks && linearFallbacks.length > 0) {
    if (focusFirstInZones(linearFallbacks, candidates.filter((candidate) => candidate !== active), activeRect)) {
      return true;
    }
  }

  const scored = candidates
    .filter((candidate) => candidate !== active)
    .map((candidate) => {
      const candidateRect = candidate.getBoundingClientRect();
      const { isAhead, primaryGap, secondaryGap, beamOverlap } = getDirectionalMetrics(
        activeRect,
        candidateRect,
        direction
      );

      if (!isAhead) return null;

      return {
        candidate,
        primaryGap,
        secondaryGap,
        beamOverlap,
      };
    })
    .filter(
      (value): value is { candidate: HTMLElement; primaryGap: number; secondaryGap: number; beamOverlap: number } =>
        value !== null
    )
    .sort((a, b) => {
      const aSameZone = getZone(a.candidate) === activeZone ? 1 : 0;
      const bSameZone = getZone(b.candidate) === activeZone ? 1 : 0;
      if (aSameZone !== bSameZone) return bSameZone - aSameZone;
      const aInBeam = a.beamOverlap > 0 ? 1 : 0;
      const bInBeam = b.beamOverlap > 0 ? 1 : 0;
      if (aInBeam !== bInBeam) return bInBeam - aInBeam;
      if (a.primaryGap !== b.primaryGap) return a.primaryGap - b.primaryGap;
      if (a.secondaryGap !== b.secondaryGap) return a.secondaryGap - b.secondaryGap;
      return b.beamOverlap - a.beamOverlap;
    });

  const target = scored[0]?.candidate;
  if (!target) {
    if (active && wrapToNextGridRow(active, direction, activeZone, candidates)) {
      return true;
    }
    if (direction === 'Right' && active) {
      if (triggerPaginationAdvance(activeZone)) {
        return true;
      }
    }

    const fallbackZones = zoneDirectionFallbacks[activeZone]?.[direction] || [];
    if (fallbackZones.length > 0) {
      return focusFirstInZones(fallbackZones, candidates.filter((candidate) => candidate !== active), activeRect);
    }
    return ensureFocusableInContext();
  }

  return applyTvFocus(target);
};
