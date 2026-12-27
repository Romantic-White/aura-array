import { createRichFragment } from './richText.ts';

export interface TooltipBadge {
  readonly text: string;
  readonly tone?: 'accent' | 'active' | 'muted' | 'gold' | 'warn';
  readonly color?: string;
}

export interface TooltipMemberChip {
  readonly name: string;
  /** Currently deployed on one of the 3 rings */
  readonly deployed?: boolean;
  /** Owned on bench / overflow (not yet deployed) */
  readonly benched?: boolean;
}

export interface TooltipRow {
  readonly badge: string;
  readonly title?: string;
  readonly condition?: string;
  readonly text: string;
  readonly active?: boolean;
  readonly current?: boolean;
  readonly tone?: 'default' | 'accent' | 'counter' | 'gold' | 'warn';
}

export interface TooltipCardData {
  readonly title: string;
  readonly subtitle?: string;
  readonly accentColor?: string;
  readonly badges?: readonly TooltipBadge[];
  readonly membersLabel?: string;
  readonly members?: readonly TooltipMemberChip[];
  readonly rows?: readonly TooltipRow[];
  readonly footer?: string;
}

const SHOW_DELAY_MS = 140;
const VIEWPORT_MARGIN = 10;
const TARGET_GAP = 10;

const CARD_STORE = new WeakMap<HTMLElement, TooltipCardData>();

let initialized = false;

/**
 * Attaches a structured, multi-line Xuan-paper tooltip card to `el`.
 * When `tapToOpen` is true, tapping `el` on coarse/touch screens opens a scrollable
 * interactive tooltip card clamped inside both portrait & landscape mobile viewports.
 */
export function setStructuredTooltip(
  el: HTMLElement,
  card: TooltipCardData,
  options?: { tapToOpen?: boolean }
): void {
  CARD_STORE.set(el, card);
  el.dataset.tipCard = '1';
  delete el.dataset.tip;
  if (options?.tapToOpen) {
    el.dataset.tipTap = '1';
  }
}

function isCoarsePointerDevice(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  );
}

function liftNativeTitle(el: HTMLElement): boolean {
  const nativeTitle = el.getAttribute('title');
  if (nativeTitle !== null) {
    if (nativeTitle.trim() && !el.dataset.tip && !CARD_STORE.has(el)) {
      el.dataset.tip = nativeTitle.trim();
    }
    el.removeAttribute('title');
  }
  return CARD_STORE.has(el) || Boolean(el.dataset.tip?.trim());
}

function findTipHost(start: EventTarget | null): HTMLElement | null {
  if (!(start instanceof Element)) return null;
  const host = start.closest<HTMLElement>('[data-tip-card], [data-tip], [title]');
  if (!host) return null;
  return liftNativeTitle(host) ? host : null;
}

function findTapTipHost(start: EventTarget | null): HTMLElement | null {
  if (!(start instanceof Element)) return null;
  const host = start.closest<HTMLElement>('[data-tip-tap="1"]');
  if (!host) return null;
  return liftNativeTitle(host) ? host : null;
}

/**
 * Parses a plain string tooltip cleanly so even legacy `|` / `｜` / `\n` strings
 * render as crisp multi-line cards instead of unbroken walls of text.
 */
function parsePlainTextToCard(rawText: string): TooltipCardData | null {
  const segments = rawText
    .split(/\n+|\s*[|｜]\s*/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  if (segments.length <= 1) {
    const colonIdx = rawText.indexOf('：');
    if (colonIdx > 0 && colonIdx <= 24 && colonIdx < rawText.length - 1) {
      const headText = rawText.slice(0, colonIdx).trim();
      const bodyText = rawText.slice(colonIdx + 1).trim();
      const clauses = bodyText
        .split('；')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      if (clauses.length > 1) {
        return {
          title: headText,
          rows: clauses.map((clause, idx) => ({
            badge: `${idx + 1}`,
            text: clause,
          })),
        };
      }
    }
    return null;
  }

  const first = segments[0];
  let title = first;
  let subtitle: string | undefined;
  const parenMatch = first.match(/^([^（(]+)[（(](.+)[）)]$/);
  if (parenMatch) {
    title = parenMatch[1].trim();
    subtitle = parenMatch[2].trim();
  }

  const badges: TooltipBadge[] = [];
  const members: TooltipMemberChip[] = [];
  const rows: TooltipRow[] = [];

  for (let i = 1; i < segments.length; i++) {
    const seg = segments[i];
    if (seg.startsWith('计件：')) {
      badges.push({ text: seg.slice(3).trim(), tone: 'muted' });
      continue;
    }
    if (seg.startsWith('成员：')) {
      const names = seg
        .slice(3)
        .split(/[、,，]/)
        .map((n) => n.trim())
        .filter(Boolean);
      for (const name of names) {
        members.push({ name });
      }
      continue;
    }
    const tierMatch = seg.match(/^(\d+件)[·\s]+([^：:]+)[：:]\s*(.+)$/);
    if (tierMatch) {
      rows.push({
        badge: tierMatch[1],
        title: tierMatch[2].trim(),
        text: tierMatch[3].trim(),
      });
      continue;
    }
    const labelIdx = seg.indexOf('：');
    if (labelIdx > 0 && labelIdx <= 12 && labelIdx < seg.length - 1) {
      rows.push({
        badge: seg.slice(0, labelIdx).trim(),
        text: seg.slice(labelIdx + 1).trim(),
      });
      continue;
    }
    rows.push({
      badge: '说明',
      text: seg,
    });
  }

  return {
    title,
    subtitle,
    badges: badges.length > 0 ? badges : undefined,
    members: members.length > 0 ? members : undefined,
    rows: rows.length > 0 ? rows : undefined,
  };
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
  let pinnedByTap = false;

  function clearTimer(): void {
    if (showTimer !== null) {
      window.clearTimeout(showTimer);
      showTimer = null;
    }
  }

  function hide(): void {
    clearTimer();
    activeHost = null;
    pinnedByTap = false;
    if (visible) {
      visible = false;
      tipEl.classList.remove('is-visible', 'is-card', 'is-interactive');
      tipEl.setAttribute('aria-hidden', 'true');
      tipEl.style.removeProperty('--gt-accent');
    }
  }

  function renderCardContent(card: TooltipCardData, showCloseBtn: boolean): void {
    tipEl.innerHTML = '';
    tipEl.classList.add('is-card');
    if (card.accentColor) {
      tipEl.style.setProperty('--gt-accent', card.accentColor);
    } else {
      tipEl.style.removeProperty('--gt-accent');
    }

    // 1. Header
    const head = document.createElement('div');
    head.className = 'gt-head';

    const titleLine = document.createElement('div');
    titleLine.className = 'gt-title-line';

    const dot = document.createElement('span');
    dot.className = 'gt-accent-dot';
    dot.setAttribute('aria-hidden', 'true');

    const titleWrap = document.createElement('div');
    titleWrap.className = 'gt-title-wrap';

    const titleEl = document.createElement('span');
    titleEl.className = 'gt-title';
    titleEl.textContent = card.title;
    titleWrap.appendChild(titleEl);

    if (card.subtitle) {
      const subEl = document.createElement('span');
      subEl.className = 'gt-subtitle';
      subEl.textContent = card.subtitle;
      titleWrap.appendChild(subEl);
    }

    titleLine.append(dot, titleWrap);

    if (showCloseBtn) {
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'gt-close-btn';
      closeBtn.setAttribute('aria-label', '关闭说明');
      closeBtn.textContent = '×';
      closeBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        hide();
      });
      titleLine.appendChild(closeBtn);
    }

    head.appendChild(titleLine);

    if (card.badges && card.badges.length > 0) {
      const badgesRow = document.createElement('div');
      badgesRow.className = 'gt-badges';
      for (const b of card.badges) {
        const pill = document.createElement('span');
        pill.className = `gt-badge is-${b.tone ?? 'muted'}`;
        pill.textContent = b.text;
        if (b.color) {
          pill.style.color = b.color;
          pill.style.borderColor = `${b.color}66`;
        }
        badgesRow.appendChild(pill);
      }
      head.appendChild(badgesRow);
    }

    tipEl.appendChild(head);

    // 2. Members Row (compact chips with deployed/benched highlight)
    if (card.members && card.members.length > 0) {
      const memWrap = document.createElement('div');
      memWrap.className = 'gt-members';

      const label = document.createElement('span');
      label.className = 'gt-members-label';
      label.textContent = card.membersLabel ?? '成员';

      const list = document.createElement('div');
      list.className = 'gt-members-list';
      for (const m of card.members) {
        const chip = document.createElement('span');
        chip.className = `gt-member-chip${m.deployed ? ' is-deployed' : m.benched ? ' is-benched' : ''}`;
        chip.textContent = m.deployed ? `✦ ${m.name}` : m.name;
        list.appendChild(chip);
      }

      memWrap.append(label, list);
      tipEl.appendChild(memWrap);
    }

    // 3. Structured Tier / Effect Rows
    if (card.rows && card.rows.length > 0) {
      const rowsWrap = document.createElement('div');
      rowsWrap.className = 'gt-rows';

      for (const r of card.rows) {
        const rowEl = document.createElement('div');
        rowEl.className = `gt-row is-tone-${r.tone ?? 'default'}${r.active ? ' is-active' : ''}${r.current ? ' is-current' : ''}`;

        const pill = document.createElement('span');
        pill.className = `gt-tier-pill${r.active ? ' is-active' : ''}${r.current ? ' is-current' : ''}`;
        pill.textContent = r.badge;

        const body = document.createElement('div');
        body.className = 'gt-row-body';

        if (r.title || r.condition) {
          const rHead = document.createElement('div');
          rHead.className = 'gt-row-head';
          if (r.title) {
            const tEl = document.createElement('strong');
            tEl.className = 'gt-row-title';
            tEl.textContent = r.title;
            rHead.appendChild(tEl);
          }
          if (r.condition) {
            const cEl = document.createElement('span');
            cEl.className = 'gt-row-cond';
            cEl.appendChild(createRichFragment(r.condition));
            rHead.appendChild(cEl);
          }
          body.appendChild(rHead);
        }

        const textEl = document.createElement('div');
        textEl.className = 'gt-row-text';
        textEl.appendChild(createRichFragment(r.text));
        body.appendChild(textEl);

        rowEl.append(pill, body);
        rowsWrap.appendChild(rowEl);
      }

      tipEl.appendChild(rowsWrap);
    }

    // 4. Optional Footer Hint
    if (card.footer) {
      const foot = document.createElement('div');
      foot.className = 'gt-footer';
      foot.appendChild(createRichFragment(card.footer));
      tipEl.appendChild(foot);
    }
  }

  function renderPlainContent(rawText: string, showCloseBtn: boolean): void {
    const parsedCard = parsePlainTextToCard(rawText);
    if (parsedCard) {
      renderCardContent(parsedCard, showCloseBtn);
      return;
    }

    tipEl.innerHTML = '';
    tipEl.classList.remove('is-card');
    tipEl.style.removeProperty('--gt-accent');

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

    // Ensure max-height never exceeds viewport minus margins (scrollable on 390px landscape height!)
    tipEl.style.maxHeight = `${Math.max(140, vh - VIEWPORT_MARGIN * 2)}px`;
    tipEl.scrollTop = 0;

    // Measure after content is mounted
    const tipRect = tipEl.getBoundingClientRect();
    const tw = Math.min(tipRect.width || 260, vw - VIEWPORT_MARGIN * 2);
    const th = Math.min(tipRect.height || 64, vh - VIEWPORT_MARGIN * 2);

    const spaceAbove = rect.top - VIEWPORT_MARGIN;
    const spaceBelow = vh - rect.bottom - VIEWPORT_MARGIN;
    const spaceRight = vw - rect.right - VIEWPORT_MARGIN;
    const spaceLeft = rect.left - VIEWPORT_MARGIN;

    let left: number;
    let top: number;
    let placement: 'top' | 'bottom' | 'right' | 'left';

    const fitsAbove = spaceAbove >= th + TARGET_GAP;
    const fitsBelow = spaceBelow >= th + TARGET_GAP;

    // For tall cards on sidebars (e.g. left synergy rail or right dock), place cleanly beside host if vertical space is tight
    if (!fitsAbove && !fitsBelow && (spaceRight >= tw + TARGET_GAP || spaceLeft >= tw + TARGET_GAP)) {
      if (spaceRight >= spaceLeft) {
        left = Math.min(vw - tw - VIEWPORT_MARGIN, rect.right + TARGET_GAP);
        placement = 'right';
      } else {
        left = Math.max(VIEWPORT_MARGIN, rect.left - tw - TARGET_GAP);
        placement = 'left';
      }
      top = rect.top + rect.height / 2 - th / 2;
      top = Math.max(VIEWPORT_MARGIN, Math.min(vh - th - VIEWPORT_MARGIN, top));
    } else {
      left = rect.left + rect.width / 2 - tw / 2;
      left = Math.max(VIEWPORT_MARGIN, Math.min(vw - tw - VIEWPORT_MARGIN, left));

      if (fitsAbove || (!fitsBelow && spaceAbove >= spaceBelow)) {
        top = Math.max(VIEWPORT_MARGIN, rect.top - th - TARGET_GAP);
        placement = 'top';
      } else {
        top = Math.min(vh - th - VIEWPORT_MARGIN, rect.bottom + TARGET_GAP);
        placement = 'bottom';
      }
    }

    // Final strict viewport clamp for both 390x844 and 844x390
    left = Math.max(VIEWPORT_MARGIN, Math.min(vw - tw - VIEWPORT_MARGIN, left));
    top = Math.max(VIEWPORT_MARGIN, Math.min(vh - th - VIEWPORT_MARGIN, top));

    tipEl.dataset.placement = placement;
    tipEl.style.left = `${Math.round(left)}px`;
    tipEl.style.top = `${Math.round(top)}px`;
  }

  function showForHost(host: HTMLElement, interactive: boolean): void {
    if (!host.isConnected) {
      hide();
      return;
    }
    const card = CARD_STORE.get(host);
    const plain = host.dataset.tip?.trim();
    if (!card && !plain) {
      hide();
      return;
    }

    if (card) {
      renderCardContent(card, interactive);
    } else if (plain) {
      renderPlainContent(plain, interactive);
    }

    tipEl.classList.toggle('is-interactive', interactive);
    tipEl.style.left = '-9999px';
    tipEl.style.top = '-9999px';
    tipEl.classList.add('is-visible');
    tipEl.setAttribute('aria-hidden', 'false');
    visible = true;
    pinnedByTap = interactive;
    activeHost = host;
    positionNearHost(host);
  }

  function scheduleShow(host: HTMLElement): void {
    if (pinnedByTap) return;
    if (activeHost === host && (visible || showTimer !== null)) return;
    clearTimer();
    activeHost = host;
    showTimer = window.setTimeout(() => {
      showTimer = null;
      if (activeHost === host) {
        showForHost(host, false);
      }
    }, SHOW_DELAY_MS);
  }

  // Desktop fine-pointer hover
  document.addEventListener(
    'pointerover',
    (ev) => {
      if (ev.pointerType === 'touch' || isCoarsePointerDevice()) {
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
      if (pinnedByTap || !activeHost) return;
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
      if (!pinnedByTap) hide();
    },
    true
  );

  // Mobile / Tap-to-inspect on informational cards (`data-tip-tap="1"`)
  document.addEventListener(
    'click',
    (ev) => {
      const target = ev.target;
      if (target instanceof Node && tipEl.contains(target)) {
        return;
      }
      const tapHost = findTapTipHost(target);
      if (tapHost) {
        if (visible && pinnedByTap && activeHost === tapHost) {
          hide();
        } else {
          showForHost(tapHost, true);
        }
        return;
      }
      hide();
    },
    true
  );

  document.addEventListener(
    'pointerdown',
    (ev) => {
      const target = ev.target;
      if (target instanceof Node && tipEl.contains(target)) {
        return;
      }
      if (pinnedByTap && findTapTipHost(target)) {
        return;
      }
      if (!pinnedByTap) {
        hide();
      }
    },
    true
  );

  document.addEventListener(
    'scroll',
    (ev) => {
      const target = ev.target;
      // Allow scrolling inside the tooltip itself on short landscape viewports!
      if (target instanceof Node && (target === tipEl || tipEl.contains(target))) {
        return;
      }
      hide();
    },
    true
  );

  window.addEventListener(
    'wheel',
    (ev) => {
      const target = ev.target;
      if (target instanceof Node && tipEl.contains(target)) {
        return;
      }
      hide();
    },
    { passive: true }
  );
  window.addEventListener('resize', hide);
  window.addEventListener('blur', hide);
  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') hide();
  });
}
