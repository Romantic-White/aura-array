import { createRichFragment } from './richText.ts';

const SHOW_DELAY_MS = 150;
const VIEWPORT_MARGIN = 12;
const TARGET_GAP = 10;

let initialized = false;

function isCoarsePointerDevice(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  );
}

function liftNativeTitle(el: HTMLElement): string | null {
  const nativeTitle = el.getAttribute('title');
  if (nativeTitle !== null) {
    if (nativeTitle.trim() && !el.dataset.tip) {
      el.dataset.tip = nativeTitle.trim();
    }
    el.removeAttribute('title');
  }
  const tip = el.dataset.tip?.trim();
  return tip ? tip : null;
}

function findTipHost(start: EventTarget | null): HTMLElement | null {
  if (!(start instanceof Element)) return null;
  const host = start.closest<HTMLElement>('[data-tip], [title]');
  if (!host) return null;
  return liftNativeTitle(host) ? host : null;
}

export function initGameTooltip(): void {
  if (initialized || typeof document === 'undefined') return;
  initialized = true;

  // Defensively lift any static native title attributes already in DOM at startup
  document.querySelectorAll<HTMLElement>('[title]').forEach((el) => {
    liftNativeTitle(el);
  });

  const tipEl = document.createElement('div');
  tipEl.className = 'game-tooltip';
  tipEl.setAttribute('role', 'tooltip');
  tipEl.setAttribute('aria-hidden', 'true');
  document.body.appendChild(tipEl);

  let activeHost: HTMLElement | null = null;
  let showTimer: number | null = null;
  let visible = false;

  function clearTimer(): void {
    if (showTimer !== null) {
      window.clearTimeout(showTimer);
      showTimer = null;
    }
  }

  function hide(): void {
    clearTimer();
    activeHost = null;
    if (visible) {
      visible = false;
      tipEl.classList.remove('is-visible');
      tipEl.setAttribute('aria-hidden', 'true');
    }
  }

  function setTooltipContent(rawText: string): void {
    tipEl.innerHTML = '';
    const colonIdx = rawText.indexOf('：');
    if (colonIdx > 0 && colonIdx <= 24 && colonIdx < rawText.length - 1) {
      const headText = rawText.slice(0, colonIdx).trim();
      const bodyText = rawText.slice(colonIdx + 1).trim();

      const head = document.createElement('div');
      head.className = 'game-tooltip-head';

      const dot = document.createElement('span');
      dot.className = 'game-tooltip-dot';
      dot.setAttribute('aria-hidden', 'true');

      const title = document.createElement('span');
      title.textContent = headText;

      head.append(dot, title);

      const body = document.createElement('div');
      body.className = 'game-tooltip-body';
      body.appendChild(createRichFragment(bodyText));

      tipEl.append(head, body);
    } else {
      const row = document.createElement('div');
      row.className = 'game-tooltip-simple';

      const dot = document.createElement('span');
      dot.className = 'game-tooltip-dot';
      dot.setAttribute('aria-hidden', 'true');

      const span = document.createElement('span');
      span.appendChild(createRichFragment(rawText));

      row.append(dot, span);
      tipEl.appendChild(row);
    }
  }

  function positionNearHost(host: HTMLElement): void {
    const rect = host.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Measure after content is mounted
    const tipRect = tipEl.getBoundingClientRect();
    const tw = tipRect.width || 220;
    const th = tipRect.height || 40;

    let left = rect.left + rect.width / 2 - tw / 2;
    left = Math.max(VIEWPORT_MARGIN, Math.min(vw - tw - VIEWPORT_MARGIN, left));

    const spaceAbove = rect.top - VIEWPORT_MARGIN;
    const spaceBelow = vh - rect.bottom - VIEWPORT_MARGIN;
    let top: number;
    let placement: 'top' | 'bottom';

    if (spaceAbove >= th + TARGET_GAP || spaceAbove >= spaceBelow) {
      top = Math.max(VIEWPORT_MARGIN, rect.top - th - TARGET_GAP);
      placement = 'top';
    } else {
      top = Math.min(vh - th - VIEWPORT_MARGIN, rect.bottom + TARGET_GAP);
      placement = 'bottom';
    }

    tipEl.dataset.placement = placement;
    tipEl.style.left = `${Math.round(left)}px`;
    tipEl.style.top = `${Math.round(top)}px`;
  }

  function showForHost(host: HTMLElement): void {
    if (!host.isConnected) {
      hide();
      return;
    }
    const text = liftNativeTitle(host);
    if (!text) {
      hide();
      return;
    }
    setTooltipContent(text);
    tipEl.style.left = '-9999px';
    tipEl.style.top = '-9999px';
    tipEl.classList.add('is-visible');
    tipEl.setAttribute('aria-hidden', 'false');
    visible = true;
    positionNearHost(host);
  }

  function scheduleShow(host: HTMLElement): void {
    if (activeHost === host && (visible || showTimer !== null)) return;
    clearTimer();
    activeHost = host;
    showTimer = window.setTimeout(() => {
      showTimer = null;
      if (activeHost === host) {
        showForHost(host);
      }
    }, SHOW_DELAY_MS);
  }

  document.addEventListener(
    'pointerover',
    (ev) => {
      if (ev.pointerType === 'touch' || isCoarsePointerDevice()) {
        hide();
        return;
      }
      const host = findTipHost(ev.target);
      if (!host) {
        hide();
        return;
      }
      scheduleShow(host);
    },
    true
  );

  document.addEventListener(
    'pointerout',
    (ev) => {
      if (!activeHost) return;
      const related = ev.relatedTarget;
      if (related instanceof Node && activeHost.contains(related)) {
        return;
      }
      const nextHost = findTipHost(related);
      if (nextHost && nextHost !== activeHost) {
        scheduleShow(nextHost);
      } else {
        hide();
      }
    },
    true
  );

  document.addEventListener(
    'focusin',
    (ev) => {
      if (isCoarsePointerDevice()) return;
      const host = findTipHost(ev.target);
      if (host) {
        scheduleShow(host);
      }
    },
    true
  );

  document.addEventListener(
    'focusout',
    () => {
      hide();
    },
    true
  );

  document.addEventListener('pointerdown', hide, true);
  document.addEventListener('touchstart', hide, { capture: true, passive: true });
  document.addEventListener('touchmove', hide, { capture: true, passive: true });
  document.addEventListener('click', hide, true);
  document.addEventListener('scroll', hide, true);
  window.addEventListener('wheel', hide, { passive: true });
  window.addEventListener('resize', hide);
  window.addEventListener('blur', hide);
  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') hide();
  });
}
