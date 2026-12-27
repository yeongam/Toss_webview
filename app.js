/* ==========================================================================
   Desk Dashboard — app.js
   Zero dependencies. Vanilla JS, PWA, Open-Meteo, agenda.json, stocks.json, status.json.
   ========================================================================== */
(() => {
  'use strict';

  /* ------------------------------------------------------------------ utils */

  const $ = (id) => document.getElementById(id);
  const pad2 = (n) => String(n).padStart(2, '0');
  const KR_WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const REDUCED_MOTION = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : { matches: false };

  /* Mobile Firefox (Gecko/WebRender on Android phone/tablet) flicker mitigation.
     index.html adds the class pre-paint; this keeps it applied even if the inline
     script was skipped. FxiOS (iOS WebKit) has no "Firefox/" token and is excluded. */
  const FIREFOX_MOBILE = (() => {
    const ua = navigator.userAgent || '';
    const platform = navigator.platform || '';
    const isGeckoFirefox = /Firefox\//i.test(ua);
    const isMobileUa = /Android|Mobile|Tablet/i.test(ua);
    const isArmTouchLinux = (navigator.maxTouchPoints || 0) > 0 && /Linux/i.test(platform) && /arm|aarch64/i.test(platform);
    return isGeckoFirefox && (isMobileUa || isArmTouchLinux);
  })();
  if (FIREFOX_MOBILE) document.documentElement.classList.add('is-firefox-mobile');

  function div(className, text) {
    const el = document.createElement('div');
    if (className) el.className = className;
    if (text != null) el.textContent = text;
    return el;
  }

  function makeSvg(viewBox, inner, cls) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', viewBox);
    svg.setAttribute('aria-hidden', 'true');
    if (cls) svg.setAttribute('class', cls);
    if (inner) svg.innerHTML = inner; // only ever called with static / numeric markup
    return svg;
  }

  function pill(text) {
    const span = document.createElement('span');
    span.className = 'glass-pill';
    const dot = document.createElement('i');
    dot.className = 'dot';
    const label = document.createElement('span');
    label.textContent = text;
    span.append(dot, label);
    return span;
  }

  /* ------------------------------------------------------------------ toast */

  let toastTimer = null;
  function toast(message, ms = 2400) {
    const el = $('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) { /* fall through to legacy path */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (_) {
      return false;
    }
  }

  /* ------------------------------------------------------- flip clock (3D) */

  const clockEls = {
    card: $('clockCard'),
    flip: $('clockFlip'),
    timer: $('clockTimer'),
    flipMeridiem: $('flipMeridiem'),
    flipDate: $('flipDate'),
    flipSeconds: $('flipSeconds'),
    hint: $('clockHint'),
    timerBack: $('timerBack'),
  };

  function makeFlapTile(prefix) {
    return {
      prefix,
      el: $(prefix),
      top: $(prefix + 'Top'),
      bottom: $(prefix + 'Bottom'),
      flapTop: $(prefix + 'TopFlap'),
      flapBottom: $(prefix + 'BottomFlap'),
      value: '',
      pending: null,
      token: 0,
      timer: null,
    };
  }

  const flapHour = makeFlapTile('flipHour');
  const flapMinute = makeFlapTile('flipMinute');
  const flapTiles = [flapHour, flapMinute];

  function paintFlapTile(tile, value) {
    tile.top.textContent = value;
    tile.bottom.textContent = value;
    tile.flapTop.textContent = value;
    tile.flapBottom.textContent = value;
    tile.el.dataset.value = value;
  }

  function settleFlapTile(tile) {
    clearTimeout(tile.timer);
    tile.timer = null;
    tile.token += 1;
    tile.el.classList.remove('flapping');
    if (tile.pending != null) tile.value = tile.pending;
    tile.pending = null;
    paintFlapTile(tile, tile.value);
  }

  /* Classic 4-layer split-flap:
   *   static top    = NEXT value  (revealed as the top flap folds away)
   *   static bottom = CURRENT value (covered when the lower flap unfolds)
   *   flap top      = CURRENT value, rotateX 0deg → -90deg with darkening
   *   flap bottom   = NEXT value,    rotateX 90deg → 0deg with shadow lifting
   */
  function setFlapValue(tile, next, animate) {
    const target = tile.pending != null ? tile.pending : tile.value;
    if (target === next) return;

    if (!animate || !tile.value || REDUCED_MOTION.matches) {
      clearTimeout(tile.timer);
      tile.timer = null;
      tile.token += 1;
      tile.pending = null;
      tile.el.classList.remove('flapping');
      tile.value = next;
      paintFlapTile(tile, next);
      return;
    }

    if (tile.el.classList.contains('flapping')) settleFlapTile(tile);
    if (tile.value === next) return;

    const prev = tile.value;
    tile.pending = next;
    tile.top.textContent = next;         // upper static half shows the new digit
    tile.bottom.textContent = prev;      // lower static half keeps the old digit
    tile.flapTop.textContent = prev;     // folding flap carries the old upper half
    tile.flapBottom.textContent = next;  // unfolding flap carries the new lower half
    tile.el.classList.remove('flapping');
    void tile.el.offsetWidth;            // restart CSS animations
    tile.el.classList.add('flapping');
    tile.el.dataset.value = next;

    const token = ++tile.token;
    // fallback in case animationend never fires (hidden tab, reduced GPU, etc.)
    tile.timer = setTimeout(() => {
      if (token === tile.token && tile.el.classList.contains('flapping')) settleFlapTile(tile);
    }, 620);
  }

  for (const tile of flapTiles) {
    const bottomHalf = tile.el.querySelector('.flap-bottom');
    if (bottomHalf) {
      bottomHalf.addEventListener('animationend', (e) => {
        if (e.animationName === 'flapUnfold' && tile.el.classList.contains('flapping')) settleFlapTile(tile);
      });
    }
  }

  clockEls.flipSeconds.addEventListener('animationend', () => clockEls.flipSeconds.classList.remove('tick'));

  const lastClock = { hour: '', minute: '', second: '', date: '', meridiem: '' };

  function tickClock() {
    const now = new Date();
    const h24 = now.getHours();
    const m = now.getMinutes();
    const s = now.getSeconds();
    const h12 = h24 % 12 || 12;
    const meridiem = h24 < 12 ? 'AM' : 'PM';
    const weekday = KR_WEEKDAYS[now.getDay()];
    const dateStr = `${pad2(now.getMonth() + 1)}.${pad2(now.getDate())} ${weekday}`;
    const hourStr = pad2(h12);
    const minStr = pad2(m);
    const secStr = pad2(s);

    if (meridiem !== lastClock.meridiem) {
      lastClock.meridiem = meridiem;
      clockEls.flipMeridiem.textContent = meridiem;
    }
    if (dateStr !== lastClock.date) {
      lastClock.date = dateStr;
      clockEls.flipDate.textContent = dateStr;
    }
    if (hourStr !== lastClock.hour) {
      const first = lastClock.hour === '';
      lastClock.hour = hourStr;
      setFlapValue(flapHour, hourStr, !first);
    }
    if (minStr !== lastClock.minute) {
      const first = lastClock.minute === '';
      lastClock.minute = minStr;
      setFlapValue(flapMinute, minStr, !first);
    }
    if (secStr !== lastClock.second) {
      const first = lastClock.second === '';
      lastClock.second = secStr;
      clockEls.flipSeconds.textContent = ':' + secStr;
      if (!first && !REDUCED_MOTION.matches && !FIREFOX_MOBILE) {
        clockEls.flipSeconds.classList.remove('tick');
        void clockEls.flipSeconds.offsetWidth;
        clockEls.flipSeconds.classList.add('tick');
      }
    }
  }

  /* ------------------------------------------------------ inline wheel timer */

  const timerEls = {
    face: $('clockTimer'),
    wheels: $('timerWheels'),
    wheelMin: $('wheelMin'),
    wheelSec: $('wheelSec'),
    run: $('timerRun'),
    count: $('timerCount'),
    fill: $('timerProgressFill'),
    toggle: $('timerToggle'),
    stop: $('timerStop'),
    back: $('timerBack'),
    status: $('timerStatus'),
  };

  const timerState = {
    faceOpen: false,
    state: 'idle', // idle | running | paused | done
    presetMin: 1,
    presetSec: 0,
    minIdx: 1,
    secIdx: 0,
    totalMs: 60000,
    remainingMs: 60000,
    endAt: 0,
    tickId: 0,
  };

  try {
    const saved = JSON.parse(localStorage.getItem('desk.timerPreset') || 'null');
    if (saved && Number.isFinite(saved.m) && Number.isFinite(saved.s)) {
      timerState.presetMin = Math.min(99, Math.max(0, Math.round(saved.m)));
      timerState.presetSec = Math.min(59, Math.max(0, Math.round(saved.s)));
    }
  } catch (_) { /* ignore */ }
  timerState.minIdx = timerState.presetMin;
  timerState.secIdx = timerState.presetSec;

  function wheelItemHeight(el) {
    const first = el.firstElementChild;
    return first ? first.getBoundingClientRect().height || 44 : 44;
  }

  function markWheelSelection(el, idx) {
    const items = el.children;
    for (let i = 0; i < items.length; i++) {
      const on = i === idx;
      items[i].classList.toggle('selected', on);
      items[i].setAttribute('aria-selected', String(on));
    }
  }

  function wheelIndex(el) {
    const h = wheelItemHeight(el);
    const max = el.children.length - 1;
    if (max < 0 || h <= 0) return 0;
    return Math.max(0, Math.min(max, Math.round(el.scrollTop / h)));
  }

  function buildWheel(el, max, initial) {
    el.innerHTML = '';
    for (let i = 0; i <= max; i++) {
      const item = document.createElement('div');
      item.className = 'wheel-item';
      item.setAttribute('role', 'option');
      item.dataset.value = String(i);
      item.textContent = pad2(i);
      item.addEventListener('click', () => {
        const idx = Number(item.dataset.value);
        el.scrollTo({ top: idx * wheelItemHeight(el), behavior: REDUCED_MOTION.matches ? 'auto' : 'smooth' });
      });
      el.appendChild(item);
    }
    el.scrollTop = initial * wheelItemHeight(el);
    markWheelSelection(el, initial);
  }

  let presetSaveTimer = null;
  function saveTimerPreset() {
    try {
      localStorage.setItem('desk.timerPreset', JSON.stringify({ m: timerState.presetMin, s: timerState.presetSec }));
    } catch (_) { /* ignore */ }
  }

  function syncWheelsToPreset(smooth) {
    timerState.minIdx = timerState.presetMin;
    timerState.secIdx = timerState.presetSec;
    const hMin = wheelItemHeight(timerEls.wheelMin);
    const hSec = wheelItemHeight(timerEls.wheelSec);
    const behavior = smooth && !REDUCED_MOTION.matches ? 'smooth' : 'auto';
    timerEls.wheelMin.scrollTo({ top: timerState.presetMin * hMin, behavior });
    timerEls.wheelSec.scrollTo({ top: timerState.presetSec * hSec, behavior });
    markWheelSelection(timerEls.wheelMin, timerState.presetMin);
    markWheelSelection(timerEls.wheelSec, timerState.presetSec);
  }

  function onWheelScroll(el, kind) {
    const idx = wheelIndex(el);
    markWheelSelection(el, idx);
    if (timerState.state !== 'idle') return;
    if (kind === 'min') { timerState.minIdx = idx; timerState.presetMin = idx; }
    else { timerState.secIdx = idx; timerState.presetSec = idx; }
    renderTimerIdleValue();
    if (presetSaveTimer) clearTimeout(presetSaveTimer);
    presetSaveTimer = setTimeout(saveTimerPreset, 450);
  }

  timerEls.wheelMin.addEventListener('scroll', () => onWheelScroll(timerEls.wheelMin, 'min'), { passive: true });
  timerEls.wheelSec.addEventListener('scroll', () => onWheelScroll(timerEls.wheelSec, 'sec'), { passive: true });

  function formatTimer(ms) {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    const mm = Math.floor(sec / 60);
    const ss = sec % 60;
    return `${pad2(mm)}:${pad2(ss)}`;
  }

  function renderTimerIdleValue() {
    if (timerState.state !== 'idle') return;
    const total = (timerState.presetMin * 60 + timerState.presetSec) * 1000;
    timerEls.count.textContent = formatTimer(total);
    timerEls.fill.style.width = '100%';
  }

  function renderTimerRun() {
    timerEls.count.textContent = formatTimer(timerState.remainingMs);
    const pct = timerState.totalMs > 0
      ? Math.max(0, Math.min(100, (timerState.remainingMs / timerState.totalMs) * 100))
      : 0;
    timerEls.fill.style.width = pct.toFixed(2) + '%';
  }

  function updateClockHint() {
    if (!clockEls.hint) return;
    const st = timerState.state;
    clockEls.card.classList.toggle('timer-live', st !== 'idle');
    if (st === 'running' || st === 'paused') clockEls.hint.textContent = `TIMER ${formatTimer(timerState.remainingMs)}`;
    else if (st === 'done') clockEls.hint.textContent = 'TIMER DONE';
    else clockEls.hint.textContent = 'TIMER';
  }

  function setTimerButtons() {
    const st = timerState.state;
    if (st === 'idle') {
      timerEls.toggle.textContent = 'Start';
      timerEls.stop.textContent = 'Stop';
      timerEls.status.textContent = 'TIMER';
    } else if (st === 'running') {
      timerEls.toggle.textContent = 'Pause';
      timerEls.stop.textContent = 'Stop';
      timerEls.status.textContent = 'RUNNING';
    } else if (st === 'paused') {
      timerEls.toggle.textContent = 'Resume';
      timerEls.stop.textContent = 'Stop';
      timerEls.status.textContent = 'PAUSED';
    } else {
      timerEls.toggle.textContent = 'Reset';
      timerEls.stop.textContent = '시계';
      timerEls.status.textContent = 'DONE';
    }
  }

  function updateTimerUI() {
    const active = timerState.state !== 'idle';
    clockEls.card.classList.toggle('run', active);
    clockEls.card.classList.toggle('done', timerState.state === 'done');
    timerEls.run.setAttribute('aria-hidden', String(!active));
    timerEls.wheels.setAttribute('aria-hidden', String(active));
    setTimerButtons();
    if (active) renderTimerRun();
    else renderTimerIdleValue();
    updateClockHint();
  }

  function openTimerFace() {
    timerState.faceOpen = true;
    clockEls.card.classList.add('timer-face');
    clockEls.card.setAttribute('role', 'group');
    clockEls.card.setAttribute('tabindex', '-1');
    clockEls.timer.setAttribute('aria-hidden', 'false');
    clockEls.flip.setAttribute('aria-hidden', 'true');
    clockEls.card.setAttribute('aria-label', '타이머 — 휠로 시간 설정');
    if (timerState.state === 'idle') syncWheelsToPreset(false);
    updateTimerUI();
  }

  function closeTimerFace() {
    timerState.faceOpen = false;
    clockEls.card.classList.remove('timer-face');
    clockEls.card.setAttribute('role', 'button');
    clockEls.card.setAttribute('tabindex', '0');
    clockEls.timer.setAttribute('aria-hidden', 'true');
    clockEls.flip.setAttribute('aria-hidden', 'false');
    clockEls.card.setAttribute('aria-label', '시계 — 탭하여 타이머로 전환');
    updateClockHint();
  }

  /* Gentle Web Audio chime — created on the user's Start tap, fully guarded. */
  let audioCtx = null;
  function ensureAudio() {
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
      }
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    } catch (_) { audioCtx = null; }
  }

  function playChime() {
    try {
      if (!audioCtx || audioCtx.state !== 'running') return;
      const t0 = audioCtx.currentTime + 0.02;
      const notes = [880, 1174.66, 1567.98]; // A5 · D6 · G6 gentle arpeggio
      notes.forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const start = t0 + i * 0.18;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.12, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.1);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(start);
        osc.stop(start + 1.2);
      });
    } catch (_) { /* audio blocked — stay silent */ }
  }

  function stopTimerLoop() {
    if (timerState.tickId) {
      clearInterval(timerState.tickId);
      timerState.tickId = 0;
    }
  }

  function startTimerLoop() {
    stopTimerLoop();
    timerState.tickId = setInterval(timerTick, 100);
  }

  function timerTick() {
    if (timerState.state !== 'running') return;
    timerState.remainingMs = Math.max(0, timerState.endAt - performance.now());
    renderTimerRun();
    updateClockHint();
    if (timerState.remainingMs <= 0) finishTimer();
  }

  function startTimer() {
    const totalSec = timerState.minIdx * 60 + timerState.secIdx;
    if (totalSec <= 0) {
      toast('휠을 돌려 시간을 먼저 맞춰 주세요', 1800);
      return;
    }
    timerState.presetMin = timerState.minIdx;
    timerState.presetSec = timerState.secIdx;
    saveTimerPreset();
    ensureAudio();
    timerState.totalMs = totalSec * 1000;
    timerState.remainingMs = timerState.totalMs;
    timerState.endAt = performance.now() + timerState.remainingMs;
    timerState.state = 'running';
    clockEls.card.classList.remove('timer-done');
    updateTimerUI();
    startTimerLoop();
  }

  function pauseTimer() {
    if (timerState.state !== 'running') return;
    timerState.remainingMs = Math.max(0, timerState.endAt - performance.now());
    timerState.state = 'paused';
    stopTimerLoop();
    renderTimerRun();
    updateTimerUI();
  }

  function resumeTimer() {
    if (timerState.state !== 'paused') return;
    timerState.endAt = performance.now() + timerState.remainingMs;
    timerState.state = 'running';
    updateTimerUI();
    startTimerLoop();
  }

  function resetTimer() {
    stopTimerLoop();
    timerState.state = 'idle';
    timerState.remainingMs = (timerState.presetMin * 60 + timerState.presetSec) * 1000;
    clockEls.card.classList.remove('timer-done');
    syncWheelsToPreset(false);
    updateTimerUI();
  }

  function finishTimer() {
    stopTimerLoop();
    timerState.remainingMs = 0;
    timerState.state = 'done';
    renderTimerRun();
    clockEls.card.classList.add('timer-done');
    updateTimerUI();
    playChime();
    if (navigator.vibrate) {
      try { navigator.vibrate([120, 80, 120]); } catch (_) { /* ignore */ }
    }
    toast('타이머 종료', 2000);
    setTimeout(() => clockEls.card.classList.remove('timer-done'), 2500);
  }

  timerEls.toggle.addEventListener('click', (e) => {
    e.stopPropagation();
    const st = timerState.state;
    if (st === 'idle') startTimer();
    else if (st === 'running') pauseTimer();
    else if (st === 'paused') resumeTimer();
    else resetTimer();
  });

  timerEls.stop.addEventListener('click', (e) => {
    e.stopPropagation();
    if (timerState.state === 'done') {
      resetTimer();
      closeTimerFace();
      return;
    }
    if (timerState.state === 'idle') {
      syncWheelsToPreset(true);
      toast('타이머 초기화', 1200);
      return;
    }
    resetTimer();
    toast('타이머 초기화', 1200);
  });

  timerEls.back.addEventListener('click', (e) => {
    e.stopPropagation();
    closeTimerFace();
  });

  clockEls.card.addEventListener('click', (e) => {
    if (e.target.closest('button') || e.target.closest('.wheel')) return;
    if (timerState.faceOpen) return;
    openTimerFace();
  });

  clockEls.card.addEventListener('keydown', (e) => {
    if (e.target !== clockEls.card) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!timerState.faceOpen) openTimerFace();
    }
  });

  window.addEventListener('resize', () => {
    if (timerState.state === 'idle' && timerEls.wheelMin.children.length) syncWheelsToPreset(false);
  }, { passive: true });

  /* ---------------------------------------------------------------- weather */

  const BUCHEON = { lat: 37.5034, lon: 126.766, name: '부천시', custom: false };
  let location = { ...BUCHEON };
  try {
    const savedLoc = JSON.parse(localStorage.getItem('desk.location.v1') || 'null');
    if (savedLoc && Number.isFinite(savedLoc.lat) && Number.isFinite(savedLoc.lon) && savedLoc.name) {
      location = { lat: savedLoc.lat, lon: savedLoc.lon, name: String(savedLoc.name), custom: true };
    }
  } catch (_) { /* ignore */ }

  const WMO = {
    0: ['맑음', 'clear'],
    1: ['대체로 맑음', 'partly'],
    2: ['부분적 흐림', 'partly'],
    3: ['흐림', 'cloudy'],
    45: ['안개', 'fog'],
    48: ['짙은 안개', 'fog'],
    51: ['약한 이슬비', 'rain'],
    53: ['이슬비', 'rain'],
    55: ['짙은 이슬비', 'rain'],
    56: ['어는 이슬비', 'rain'],
    57: ['어는 이슬비', 'rain'],
    61: ['약한 비', 'rain'],
    63: ['비', 'rain'],
    65: ['강한 비', 'rain'],
    66: ['어는 비', 'rain'],
    67: ['어는 비', 'rain'],
    71: ['약한 눈', 'snow'],
    73: ['눈', 'snow'],
    75: ['강한 눈', 'snow'],
    77: ['눈 알갱이', 'snow'],
    80: ['약한 소나기', 'rain'],
    81: ['소나기', 'rain'],
    82: ['강한 소나기', 'rain'],
    85: ['약한 눈 소나기', 'snow'],
    86: ['눈 소나기', 'snow'],
    95: ['뇌우', 'thunder'],
    96: ['뇌우 · 우박', 'thunder'],
    99: ['강한 뇌우 · 우박', 'thunder'],
  };

  function describeWmo(code) {
    if (WMO[code]) return WMO[code];
    const n = Number(code);
    if (!Number.isFinite(n)) return ['흐림', 'cloudy'];
    if (n >= 95) return ['뇌우', 'thunder'];
    if (n >= 85) return ['눈', 'snow'];
    if (n >= 80) return ['소나기', 'rain'];
    if (n >= 71) return ['눈', 'snow'];
    if (n >= 51) return ['비', 'rain'];
    return ['흐림', 'cloudy'];
  }

  /* ---- Weather SVG icons: translucent 3D-style frosted glass ---- */

  const CLOUD_PATH = 'M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z';

  function iconDefs() {
    return `<defs>
      <linearGradient id="wg-cloud" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffffff" stop-opacity=".97"/>
        <stop offset=".5" stop-color="#e6ebf3" stop-opacity=".86"/>
        <stop offset="1" stop-color="#95a1b6" stop-opacity=".5"/>
      </linearGradient>
      <radialGradient id="wg-sun" cx="35%" cy="30%" r="80%">
        <stop offset="0" stop-color="#ffffff"/>
        <stop offset=".55" stop-color="#eef2f8"/>
        <stop offset="1" stop-color="#a3aec2" stop-opacity=".85"/>
      </radialGradient>
      <linearGradient id="wg-moon" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#ffffff"/>
        <stop offset=".6" stop-color="#dfe6f1"/>
        <stop offset="1" stop-color="#8f9bb2" stop-opacity=".9"/>
      </linearGradient>
      <linearGradient id="wg-rain" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#f1f6fe" stop-opacity=".95"/>
        <stop offset="1" stop-color="#9db3d2" stop-opacity=".55"/>
      </linearGradient>
      <linearGradient id="wg-bolt" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffffff"/>
        <stop offset="1" stop-color="#b7c4da"/>
      </linearGradient>
    </defs>`;
  }

  function sunGroup(cx, cy, r, opacity = 1) {
    let rays = '';
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI / 4) * i;
      const x1 = Math.cos(a) * r * 1.38;
      const y1 = Math.sin(a) * r * 1.38;
      const x2 = Math.cos(a) * r * 1.84;
      const y2 = Math.sin(a) * r * 1.84;
      rays += `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="rgba(255,255,255,.76)" stroke-width="${(r * 0.17).toFixed(2)}" stroke-linecap="round"/>`;
    }
    return `<g transform="translate(${cx} ${cy})" opacity="${opacity}" class="pulse-soft">
      ${rays}
      <circle r="${r}" fill="url(#wg-sun)" stroke="rgba(255,255,255,.55)" stroke-width=".45"/>
      <ellipse cx="${(-r * 0.3).toFixed(2)}" cy="${(-r * 0.36).toFixed(2)}" rx="${(r * 0.42).toFixed(2)}" ry="${(r * 0.25).toFixed(2)}" fill="rgba(255,255,255,.75)" transform="rotate(-25)" opacity=".65"/>
    </g>`;
  }

  function moonGroup(transform = '') {
    return `<g ${transform ? `transform="${transform}"` : ''} class="pulse-soft">
      <path d="M20.3 14.7A8.6 8.6 0 0 1 9.3 3.7a.55.55 0 0 0-.76-.68A9.6 9.6 0 1 0 21 15.46a.55.55 0 0 0-.7-.76Z" fill="url(#wg-moon)" stroke="rgba(255,255,255,.6)" stroke-width=".45" stroke-linejoin="round"/>
      <path d="M5.6 9.4c1.4-2.3 3.7-3.7 6.2-4" fill="none" stroke="rgba(255,255,255,.7)" stroke-width=".8" stroke-linecap="round" opacity=".6"/>
    </g>`;
  }

  function cloudGroup(transform = '', opacity = 1) {
    return `<g ${transform ? `transform="${transform}"` : ''} opacity="${opacity}">
      <path d="${CLOUD_PATH}" fill="url(#wg-cloud)" stroke="rgba(255,255,255,.55)" stroke-width=".45" stroke-linejoin="round"/>
      <ellipse cx="10.2" cy="11.8" rx="3.4" ry="1.35" fill="rgba(255,255,255,.6)" transform="rotate(-14 10.2 11.8)" opacity=".45"/>
    </g>`;
  }

  function weatherIconHTML(kind, isDay) {
    let body = '';
    switch (kind) {
      case 'clear':
        body = isDay ? sunGroup(12, 12, 4.4) : moonGroup('translate(0.5 0.3) scale(0.94)');
        break;
      case 'partly':
        body = isDay
          ? sunGroup(9.2, 8.6, 3.1) + cloudGroup('translate(4.6 6.9) scale(0.78)')
          : moonGroup('translate(-0.6 -0.9) scale(0.66)') + cloudGroup('translate(4.6 6.9) scale(0.78)');
        break;
      case 'cloudy':
        body = cloudGroup('translate(4.7 1.4) scale(0.7)', 0.5) + cloudGroup('translate(-0.4 4.9) scale(0.88)');
        break;
      case 'fog':
        body = cloudGroup('translate(0.8 0.6) scale(0.82)') +
          `<g stroke="rgba(255,255,255,.62)" stroke-width="1.15" stroke-linecap="round">
            <line x1="5.5" y1="18.4" x2="18.5" y2="18.4"/>
            <line x1="7.5" y1="20.6" x2="16.5" y2="20.6" opacity=".75"/>
            <line x1="6.2" y1="22.7" x2="14.2" y2="22.7" opacity=".5"/>
          </g>`;
        break;
      case 'rain':
        body = cloudGroup('translate(0.9 0.4) scale(0.82)') +
          `<g stroke="url(#wg-rain)" stroke-width="1.35" stroke-linecap="round">
            <line class="drop" x1="9" y1="17.4" x2="8.2" y2="20" />
            <line class="drop" x1="12.8" y1="17.4" x2="12" y2="20" />
            <line class="drop" x1="16.6" y1="17.4" x2="15.8" y2="20" />
          </g>`;
        break;
      case 'snow':
        body = cloudGroup('translate(0.9 0.2) scale(0.82)') +
          `<g fill="#eef4fd" class="pulse-soft">
            <circle cx="8" cy="18.6" r=".95"/>
            <circle cx="12.2" cy="19.8" r=".95" opacity=".85"/>
            <circle cx="16.2" cy="18.6" r=".95"/>
            <circle cx="10.1" cy="21.6" r=".85" opacity=".7"/>
            <circle cx="14.3" cy="21.6" r=".85" opacity=".7"/>
          </g>`;
        break;
      case 'thunder':
        body = cloudGroup('translate(0.9 0.2) scale(0.82)') +
          `<path class="bolt" d="M13.4 15.3 10.4 19.9h2.3l-1.1 2.9 4-4.6h-2.4l1-2.9Z" fill="url(#wg-bolt)" stroke="rgba(255,255,255,.55)" stroke-width=".35" stroke-linejoin="round"/>`;
        break;
      default:
        body = cloudGroup('translate(0.8 1.5) scale(0.86)');
    }
    return `<svg viewBox="0 0 24 24">${iconDefs()}${body}</svg>`;
  }

  const weatherEls = {
    cityName: $('cityName'),
    cityBtn: $('cityBtn'),
    icon: $('weatherIcon'),
    temp: $('weatherTemp'),
    cond: $('weatherCond'),
    feels: $('weatherFeels'),
    min: $('rangeMin'),
    max: $('rangeMax'),
    dot: $('rangeDot'),
  };

  let weatherBusy = false;
  let weatherLastTs = 0;

  function roundOrNull(v) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n) : null;
  }

  function renderWeather(w) {
    if (!w) return;
    weatherEls.temp.textContent = w.temp != null ? `${w.temp}°` : '--°';
    weatherEls.feels.textContent = w.feels != null ? `${w.feels}°` : '--°';
    weatherEls.cond.textContent = w.label || '—';
    weatherEls.icon.innerHTML = weatherIconHTML(w.kind, w.isDay);
    weatherEls.min.textContent = w.min != null ? `${w.min}°` : '--°';
    weatherEls.max.textContent = w.max != null ? `${w.max}°` : '--°';
    let pct = 50;
    if (w.temp != null && w.min != null && w.max != null) {
      if (w.max === w.min) pct = 50;
      else pct = Math.min(100, Math.max(0, ((w.temp - w.min) / (w.max - w.min)) * 100));
    }
    weatherEls.dot.style.left = pct.toFixed(1) + '%';
  }

  async function loadWeather() {
    if (weatherBusy) return;
    weatherBusy = true;
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(location.lat)}&longitude=${encodeURIComponent(location.lon)}&current=temperature_2m,apparent_temperature,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`;
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error('Open-Meteo HTTP ' + res.status);
      const data = await res.json();
      const cur = data.current || {};
      const daily = data.daily || {};
      const [label, kind] = describeWmo(cur.weather_code);
      const weather = {
        temp: roundOrNull(cur.temperature_2m),
        feels: roundOrNull(cur.apparent_temperature),
        code: Number.isFinite(Number(cur.weather_code)) ? Number(cur.weather_code) : null,
        isDay: cur.is_day === 1 || cur.is_day === true,
        min: roundOrNull((daily.temperature_2m_min || [])[0]),
        max: roundOrNull((daily.temperature_2m_max || [])[0]),
        label,
        kind: cur.weather_code == null ? 'cloudy' : kind,
      };
      weatherLastTs = Date.now();
      renderWeather(weather);
      try {
        localStorage.setItem('desk.weather.v1', JSON.stringify({ location, weather, ts: weatherLastTs }));
      } catch (_) { /* ignore */ }
    } catch (err) {
      console.warn('[desk] weather load failed', err);
      if (!weatherLastTs) {
        try {
          const cached = JSON.parse(localStorage.getItem('desk.weather.v1') || 'null');
          if (cached && cached.weather && cached.location && cached.location.lat === location.lat && cached.location.lon === location.lon) {
            renderWeather(cached.weather);
            weatherEls.cond.title = '오프라인 캐시';
          } else {
            weatherEls.cond.textContent = '날씨를 불러올 수 없어요';
          }
        } catch (_) {
          weatherEls.cond.textContent = '날씨를 불러올 수 없어요';
        }
      }
    } finally {
      weatherBusy = false;
    }
  }

  let cityResetBtn = null;
  function updateCityUI() {
    weatherEls.cityName.textContent = location.name;
    if (!cityResetBtn) {
      const group = document.querySelector('.city-group');
      if (group) {
        cityResetBtn = document.createElement('button');
        cityResetBtn.type = 'button';
        cityResetBtn.id = 'cityReset';
        cityResetBtn.className = 'city-reset';
        cityResetBtn.textContent = '↺ 부천시';
        cityResetBtn.title = '부천시로 되돌리기';
        cityResetBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          setLocation({ ...BUCHEON });
          toast('부천시 날씨로 되돌렸어요');
        });
        group.appendChild(cityResetBtn);
      }
    }
    if (cityResetBtn) cityResetBtn.hidden = !location.custom;
  }

  function setLocation(next) {
    location = { ...next };
    try {
      if (location.custom) localStorage.setItem('desk.location.v1', JSON.stringify({ lat: location.lat, lon: location.lon, name: location.name }));
      else localStorage.removeItem('desk.location.v1');
    } catch (_) { /* ignore */ }
    updateCityUI();
    weatherLastTs = 0;
    loadWeather();
  }

  function useGeolocation() {
    if (!('geolocation' in navigator)) {
      toast('이 기기에서는 위치를 사용할 수 없어요');
      return;
    }
    toast('현재 위치를 확인하는 중…', 1400);
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;
      let name = '현재 위치';
      try {
        const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&localityLanguage=ko`, { cache: 'force-cache' });
        if (r.ok) {
          const j = await r.json();
          name = j.city || j.locality || j.principalSubdivision || name;
        }
      } catch (_) { /* keep generic name */ }
      setLocation({ lat, lon, name, custom: true });
      toast(`${name} 날씨로 전환했어요`);
    }, (err) => {
      console.warn('[desk] geolocation', err);
      toast('위치 권한이 없어 부천시를 유지합니다');
    }, { enableHighAccuracy: false, timeout: 9000, maximumAge: 600000 });
  }

  weatherEls.cityBtn.addEventListener('click', useGeolocation);

  /* ------------------------------------------------------------------ media */

  const YOUTUBE_URL = 'https://m.youtube.com';
  const YOUTUBE_INTENT = 'intent://m.youtube.com/#Intent;scheme=https;package=com.google.android.youtube;end';

  const mediaState = {
    connected: false,
    source: 'YOUTUBE',
    title: 'YouTube 대기 중',
    artist: '탭하여 YouTube 열기',
    albumArt: '',
    positionSec: 0,
    durationSec: 0,
    isPlaying: false,
    contentIntentUrl: '',
    _basePos: 0,
    _baseTime: Date.now(),
  };

  const mediaEls = {
    source: $('mediaSource'),
    badge: $('mediaBadge'),
    cover: $('mediaCover'),
    coverOrb: $('coverOrb'),
    art: $('mediaArt'),
    title: $('mediaTitle'),
    artist: $('mediaArtist'),
    fill: $('mediaFill'),
    elapsed: $('mediaElapsed'),
    duration: $('mediaDuration'),
    prev: $('mediaPrev'),
    play: $('mediaPlay'),
    playIcon: $('mediaPlayIcon'),
    next: $('mediaNext'),
    infoBtn: $('mediaInfoBtn'),
    drawer: $('mediaDrawer'),
  };

  const PLAY_ICON = '<path d="M8 5.2v13.6L19 12z"/>';
  const PAUSE_ICON = '<path d="M7 5h3.4v14H7zM13.6 5H17v14h-3.6z"/>';

  function fmtTime(totalSec) {
    const n = Number(totalSec);
    if (!Number.isFinite(n) || n < 0) return '0:00';
    const sec = Math.floor(n);
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return h > 0 ? `${h}:${pad2(m)}:${pad2(s)}` : `${m}:${pad2(s)}`;
  }

  function currentMediaPos() {
    const dur = Number(mediaState.durationSec) || 0;
    let pos = Number(mediaState.positionSec) || 0;
    if (mediaState.isPlaying) {
      pos = (Number(mediaState._basePos) || 0) + (Date.now() - mediaState._baseTime) / 1000;
    }
    if (dur > 0) pos = Math.min(pos, dur);
    return Math.max(0, pos);
  }

  function renderMediaProgress() {
    const pos = currentMediaPos();
    const dur = Number(mediaState.durationSec) || 0;
    const pct = dur > 0 ? Math.min(100, Math.max(0, (pos / dur) * 100)) : 0;
    mediaEls.fill.style.width = pct.toFixed(2) + '%';
    mediaEls.elapsed.textContent = fmtTime(pos);
    mediaEls.duration.textContent = fmtTime(dur);
  }

  function renderMedia() {
    mediaEls.source.textContent = String(mediaState.source || 'YOUTUBE').toUpperCase();
    if (mediaState.connected) {
      mediaEls.title.textContent = mediaState.title || '재생 중인 미디어';
      mediaEls.artist.textContent = mediaState.artist || (mediaState.isPlaying ? '재생 중' : '일시정지');
    } else {
      mediaEls.title.textContent = mediaState.title || 'YouTube 대기 중';
      mediaEls.artist.textContent = mediaState.artist || '탭하여 YouTube 열기';
    }
    mediaEls.playIcon.innerHTML = mediaState.isPlaying ? PAUSE_ICON : PLAY_ICON;
    mediaEls.play.setAttribute('aria-label', mediaState.isPlaying ? '일시정지' : '재생');

    if (mediaState.albumArt) {
      if (mediaEls.art.getAttribute('src') !== mediaState.albumArt) {
        mediaEls.art.hidden = false;
        mediaEls.art.src = mediaState.albumArt;
        mediaEls.art.onerror = () => {
          mediaEls.art.hidden = true;
          mediaEls.coverOrb.style.display = '';
        };
      }
      mediaEls.coverOrb.style.display = 'none';
    } else {
      mediaEls.art.hidden = true;
      mediaEls.art.removeAttribute('src');
      mediaEls.coverOrb.style.display = '';
    }
    renderMediaProgress();
  }

  function applyMediaPayload(payload) {
    if (typeof payload === 'string') {
      try { payload = JSON.parse(payload); } catch (_) { return false; }
    }
    if (!payload || typeof payload !== 'object') return false;

    mediaState.connected = true;
    if (payload.source != null && payload.source !== '') mediaState.source = String(payload.source);
    if (payload.title != null) mediaState.title = String(payload.title);
    if (payload.artist != null) mediaState.artist = String(payload.artist);
    if (payload.albumArt != null) mediaState.albumArt = String(payload.albumArt);
    if (payload.contentIntentUrl != null) mediaState.contentIntentUrl = String(payload.contentIntentUrl);
    if (payload.isPlaying != null) mediaState.isPlaying = Boolean(payload.isPlaying);

    const dur = Number(payload.durationSec);
    if (Number.isFinite(dur) && dur >= 0) mediaState.durationSec = dur;
    const pos = Number(payload.positionSec);
    if (Number.isFinite(pos) && pos >= 0) {
      mediaState.positionSec = pos;
      mediaState._basePos = pos;
      mediaState._baseTime = Date.now();
    }
    renderMedia();
    return true;
  }

  function resetMedia() {
    Object.assign(mediaState, {
      connected: false,
      source: 'YOUTUBE',
      title: 'YouTube 대기 중',
      artist: '탭하여 YouTube 열기',
      albumArt: '',
      positionSec: 0,
      durationSec: 0,
      isPlaying: false,
      contentIntentUrl: '',
      _basePos: 0,
      _baseTime: Date.now(),
    });
    renderMedia();
  }

  // Global bridge hook for an optional Android WebView wrapper (NotificationListenerService).
  // Accepts an object or a JSON string:
  //   { source, title, artist, albumArt, positionSec, durationSec, isPlaying, contentIntentUrl }
  window.DeskMediaBridge = {
    version: 1,
    update: applyMediaPayload,
    clear: resetMedia,
  };

  function openMediaTarget() {
    const isAndroid = /Android/i.test(navigator.userAgent);
    const url = (mediaState.connected && mediaState.contentIntentUrl) || YOUTUBE_URL;
    if (isAndroid && url === YOUTUBE_URL) {
      window.location.href = YOUTUBE_INTENT;
      setTimeout(() => window.open(YOUTUBE_URL, '_blank', 'noopener'), 700);
      return;
    }
    window.open(url, '_blank', 'noopener');
  }

  mediaEls.badge.addEventListener('click', openMediaTarget);
  mediaEls.cover.addEventListener('click', openMediaTarget);
  mediaEls.title.addEventListener('click', openMediaTarget);
  mediaEls.title.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openMediaTarget();
    }
  });

  mediaEls.play.addEventListener('click', () => {
    if (mediaState.connected) toast('재생 제어는 연결된 기기에서 해 주세요');
    else openMediaTarget();
  });
  mediaEls.prev.addEventListener('click', () => {
    if (mediaState.connected) toast('이전 트랙은 연결된 기기에서 제어해 주세요');
    else openMediaTarget();
  });
  mediaEls.next.addEventListener('click', () => {
    if (mediaState.connected) toast('다음 트랙은 연결된 기기에서 제어해 주세요');
    else openMediaTarget();
  });

  mediaEls.infoBtn.addEventListener('click', () => {
    const willShow = mediaEls.drawer.hidden;
    mediaEls.drawer.hidden = !willShow;
    mediaEls.infoBtn.setAttribute('aria-expanded', String(willShow));
  });

  /* ----------------------------------------------------------- data sources */
  /* The public repo ships clean sample data (agenda.json / status.json with
   * "sample": true). A device can point at its own JSON (e.g. a GitHub Secret
   * Gist Raw URL) through localStorage keys desk.agendaUrl / desk.statusUrl —
   * set in the 데이터 연결 modal or with the one-tap query
   * ?agenda=<url>&status=<url> (stripped from the address bar right away).
   * ?resetData=1 clears both overrides and returns to the bundled sample data.
   */

  const DATA_DEFAULT_FILES = { agenda: './agenda.json', status: './status.json' };
  const DATA_STORE_KEYS = { agenda: 'desk.agendaUrl', status: 'desk.statusUrl' };
  const dataSource = {
    agendaUrl: '',
    statusUrl: '',
    warned: new Set(),
  };

  function sanitizeDataUrl(raw) {
    const s = String(raw == null ? '' : raw).trim();
    if (!s) return '';
    try {
      const u = new URL(s, window.location.href);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
      return u.href;
    } catch (_) {
      return null;
    }
  }

  function readStoredDataUrl(kind) {
    try {
      const v = sanitizeDataUrl(localStorage.getItem(DATA_STORE_KEYS[kind]));
      return v && v !== '' ? v : '';
    } catch (_) {
      return '';
    }
  }

  function writeStoredDataUrl(kind, url) {
    try {
      if (url) localStorage.setItem(DATA_STORE_KEYS[kind], url);
      else localStorage.removeItem(DATA_STORE_KEYS[kind]);
    } catch (_) { /* ignore */ }
  }

  function resetDataSources() {
    writeStoredDataUrl('agenda', '');
    writeStoredDataUrl('status', '');
    dataSource.agendaUrl = '';
    dataSource.statusUrl = '';
    dataSource.warned.clear();
  }

  function applyDataQueryOverrides() {
    let params;
    try { params = new URLSearchParams(window.location.search); } catch (_) { return; }
    let touched = false;
    let reset = false;
    const applied = [];

    if (params.has('resetData')) {
      const v = String(params.get('resetData') || '').toLowerCase();
      if (v === '' || v === '1' || v === 'true' || v === 'yes') {
        writeStoredDataUrl('agenda', '');
        writeStoredDataUrl('status', '');
        reset = true;
        touched = true;
      }
      params.delete('resetData');
    }

    for (const kind of ['agenda', 'status']) {
      if (!params.has(kind)) continue;
      const raw = params.get(kind) || '';
      touched = true;
      if (!raw.trim()) {
        writeStoredDataUrl(kind, '');
      } else {
        const url = sanitizeDataUrl(raw);
        if (url) {
          writeStoredDataUrl(kind, url);
          applied.push(kind);
        } else {
          toast('데이터 URL은 http(s) 주소만 연결할 수 있어요', 3000);
        }
      }
      params.delete(kind);
    }

    if (touched) {
      const rest = params.toString();
      const clean = window.location.pathname + (rest ? '?' + rest : '') + window.location.hash;
      try { history.replaceState(null, '', clean); } catch (_) { /* ignore */ }
    }

    dataSource.agendaUrl = readStoredDataUrl('agenda');
    dataSource.statusUrl = readStoredDataUrl('status');

    if (reset) toast('샘플 데이터로 초기화했어요', 2200);
    else if (applied.length) toast('개인 데이터 URL을 이 기기에 저장했어요', 2400);
  }

  async function fetchDataJson(kind) {
    const override = dataSource[kind + 'Url'];
    if (override) {
      try {
        const res = await fetch(override, { cache: 'no-store', credentials: 'omit' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        return { data, fromOverride: true };
      } catch (err) {
        console.warn(`[desk] ${kind} override load failed`, err);
        const key = kind + '|' + override;
        if (!dataSource.warned.has(key)) {
          dataSource.warned.add(key);
          toast('개인 데이터를 불러오지 못해 샘플로 표시할게요', 3000);
        }
      }
    }
    const res = await fetch(DATA_DEFAULT_FILES[kind], { cache: 'no-store' });
    if (!res.ok) throw new Error(DATA_DEFAULT_FILES[kind] + ' HTTP ' + res.status);
    const data = await res.json();
    return { data, fromOverride: false };
  }

  function isSampleData(data, fromOverride) {
    return !!(data && data.sample === true && !fromOverride);
  }

  /* --------------------------------------------------------------- USAGE AI */

  const usageEls = {
    card: $('usageCard'),
    stamp: $('usageStamp'),
    stampText: $('usageStampText'),
    openaiLabel: $('usageOpenaiLabel'),
    openaiNote: $('usageOpenaiNote'),
    openaiFill: $('usageOpenaiFill'),
    openaiValue: $('usageOpenaiValue'),
    claudeRow: $('usageRowClaude'),
    claudeSub: $('usageClaudeSub'),
    claudeBar: $('usageClaudeBar'),
    claudeFill: $('usageClaudeFill'),
    claudeValue: $('usageClaudeValue'),
    claudeCredit: $('usageClaudeCredit'),
  };

  let usageData = null;
  let usageBusy = false;
  let usageSample = true;

  function fmtUsd(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return '—';
    return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmtUsageStamp(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    try {
      const parts = new Intl.DateTimeFormat('ko-KR', {
        timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
      }).formatToParts(d);
      const map = {};
      for (const p of parts) map[p.type] = p.value;
      const hh = map.hour === '24' ? '00' : map.hour;
      return `${map.month}.${map.day} ${hh}:${map.minute}`;
    } catch (_) {
      return d.toISOString();
    }
  }

  function renderUsage(data) {
    if (!data) return;
    const o = data.openai || {};
    const c = data.claude || {};
    usageEls.stampText.textContent = `${usageSample ? 'SAMPLE' : 'LIVE'} · ${fmtUsageStamp(data.updatedAt)}`;
    usageEls.stamp.classList.remove('offline');
    usageEls.stamp.classList.toggle('sample', usageSample);
    usageEls.stamp.title = usageSample
      ? '샘플 데이터 · ⚙ 데이터 연결에서 내 status.json URL을 연결할 수 있어요'
      : '개인 URL 연결됨';

    // OpenAI row: balance / max as a silver-white frosted bar
    usageEls.openaiLabel.textContent = o.label || 'OpenAI API';
    usageEls.openaiNote.textContent = o.note || '';
    const bal = Number(o.balanceUsd);
    const max = Number(o.maxUsd);
    usageEls.openaiValue.textContent = Number.isFinite(bal) ? fmtUsd(bal) : '—';
    let opct = 0;
    if (Number.isFinite(bal) && Number.isFinite(max) && max > 0) opct = Math.max(0, Math.min(100, (bal / max) * 100));
    usageEls.openaiFill.style.width = opct.toFixed(1) + '%';
    usageEls.openaiFill.classList.toggle('positive', opct > 0);

    // Claude row: session % bar + weekly & credit sub info
    const pct = c.percentUsed == null ? null : Number(c.percentUsed);
    const weekly = c.weeklyPercentUsed == null ? null : Number(c.weeklyPercentUsed);
    const hasPct = pct != null && Number.isFinite(pct);
    usageEls.claudeRow.classList.toggle('is-null', !hasPct);
    if (hasPct) {
      usageEls.claudeBar.classList.remove('is-idle');
      usageEls.claudeFill.style.width = Math.max(0, Math.min(100, pct)).toFixed(1) + '%';
      usageEls.claudeFill.classList.toggle('positive', pct > 0);
      usageEls.claudeValue.textContent = `${Math.round(pct)}%`;
      const sub = [];
      sub.push(`세션 ${Math.round(pct)}%`);
      if (weekly != null && Number.isFinite(weekly)) sub.push(`주간 ${Math.round(weekly)}%`);
      usageEls.claudeSub.textContent = sub.join(' · ');
      const credit = Number(c.creditUsd);
      usageEls.claudeCredit.textContent = Number.isFinite(credit) ? fmtUsd(credit) : '';
    } else {
      usageEls.claudeBar.classList.add('is-idle');
      usageEls.claudeFill.style.width = '0%';
      usageEls.claudeFill.classList.remove('positive');
      usageEls.claudeValue.textContent = '—';
      usageEls.claudeSub.textContent = c.windowLabel || '세션 확인 중';
      usageEls.claudeCredit.textContent = '';
    }
  }

  async function loadUsage() {
    if (usageBusy) return;
    usageBusy = true;
    try {
      const { data, fromOverride } = await fetchDataJson('status');
      usageSample = isSampleData(data, fromOverride);
      usageData = data;
      renderUsage(data);
      updateSampleIndicators();
    } catch (err) {
      console.warn('[desk] usage load failed', err);
      if (!usageData) {
        usageEls.stamp.classList.add('offline');
        usageEls.stampText.textContent = 'OFFLINE';
      }
    } finally {
      usageBusy = false;
    }
  }

  function openUsageModal() {
    const d = usageData || {};
    const o = d.openai || {};
    const c = d.claude || {};
    const body = [];

    const p = document.createElement('p');
    p.className = 'modal-detail';
    p.textContent = `마지막 업데이트 ${fmtUsageStamp(d.updatedAt)} KST · 1분마다 자동 갱신`;
    body.push(p);

    if (usageSample) {
      const hint = document.createElement('p');
      hint.className = 'modal-detail';
      hint.textContent = '지금은 샘플 데이터를 표시하고 있어요 · 데이터 연결에서 내 status.json URL을 연결할 수 있어요.';
      body.push(hint);
    }

    const claudeBits = [];
    if (c.windowLabel) claudeBits.push(c.windowLabel);
    if (c.creditUsd != null) claudeBits.push(`크레딧 ${fmtUsd(c.creditUsd)}`);
    if (c.resetLabel) claudeBits.push(c.resetLabel);
    if (claudeBits.length) {
      const s = document.createElement('p');
      s.className = 'modal-detail';
      s.textContent = claudeBits.join(' · ');
      body.push(s);
    }

    const grid = div('stock-stats');
    const cells = [
      ['OpenAI 잔액', Number.isFinite(Number(o.balanceUsd)) ? fmtUsd(o.balanceUsd) : '—'],
      ['OpenAI 한도', Number.isFinite(Number(o.maxUsd)) ? fmtUsd(o.maxUsd) : '—'],
      ['OpenAI 설정', o.note || '—'],
      ['Claude 세션', c.percentUsed != null ? `${Math.round(Number(c.percentUsed))}%` : '—'],
      ['Claude 주간', c.weeklyPercentUsed != null ? `${Math.round(Number(c.weeklyPercentUsed))}%` : '—'],
      ['Claude 크레딧', c.creditUsd != null ? fmtUsd(c.creditUsd) : '—'],
      ['초기화', c.resetLabel || '—'],
      ['업데이트', fmtUsageStamp(d.updatedAt)],
    ];
    for (const [label, value] of cells) {
      const cell = div('stock-stat');
      const s = document.createElement('span');
      s.textContent = label;
      const b = document.createElement('b');
      b.textContent = value;
      cell.append(s, b);
      grid.appendChild(cell);
    }
    body.push(grid);

    openModal({
      head: [pill('USAGE · AI'), pill(usageSample ? 'SAMPLE' : 'LIVE')],
      title: 'AI 사용량 한도',
      body,
      actions: [
        { label: '데이터 연결', onClick: openDataModal },
        { label: '확인', primary: true, onClick: closeModal },
      ],
    });
  }

  usageEls.card.addEventListener('click', openUsageModal);
  usageEls.card.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openUsageModal();
    }
  });

  /* ---------------------------------------------------------------- agenda */

  let agendaItems = [];
  let agendaLoaded = false;
  let agendaSample = true;
  let lastKstDay = '';

  function kstDateStr(date = new Date()) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
      }).formatToParts(date);
      const map = {};
      for (const p of parts) map[p.type] = p.value;
      return `${map.year}-${map.month}-${map.day}`;
    } catch (_) {
      return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
    }
  }

  function parseYMD(str) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(str || ''));
    return m ? { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) } : null;
  }

  function dayDiff(fromYMD, toYMD) {
    const a = parseYMD(fromYMD);
    const b = parseYMD(toYMD);
    if (!a || !b) return null;
    return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86400000);
  }

  function ddayInfo(dateStr) {
    const diff = dayDiff(kstDateStr(), dateStr);
    if (diff === null) return { label: '—', diff: null, past: false };
    if (diff === 0) return { label: 'D-Day', diff, past: false };
    if (diff > 0) return { label: `D-${diff}`, diff, past: false };
    return { label: `D+${-diff}`, diff, past: true };
  }

  function formatDateKo(dateStr) {
    const p = parseYMD(dateStr);
    if (!p) return String(dateStr || '');
    const wd = KR_WEEKDAYS[new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay()];
    return `${p.y}.${pad2(p.m)}.${pad2(p.d)} (${wd})`;
  }

  function compactDate(dateStr) {
    const p = parseYMD(dateStr);
    return p ? `${pad2(p.m)}.${pad2(p.d)}` : String(dateStr || '');
  }

  function sortedAgenda() {
    return agendaItems
      .slice()
      .sort((a, b) => {
        const da = String(a.date || '9999-99-99');
        const db = String(b.date || '9999-99-99');
        return da < db ? -1 : da > db ? 1 : 0;
      });
  }

  function chevronSvg() {
    return makeSvg('0 0 24 24', '<path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>', 'agenda-chevron');
  }

  function renderAgenda() {
    const list = $('agendaList');
    if (!list) return;
    list.innerHTML = '';
    const items = sortedAgenda();
    const countBadge = $('agendaCount');
    if (!items.length) {
      if (countBadge) countBadge.hidden = true;
      list.appendChild(div('agenda-empty', agendaLoaded ? '예정된 일정이 없어요' : '일정을 불러오지 못했어요'));
      return;
    }
    const today = kstDateStr();
    const upcoming = items.filter((it) => {
      const d = dayDiff(today, it.date);
      return d !== null && d >= 0;
    });
    const pool = upcoming.length ? upcoming : items;
    const top = pool.slice(0, 2);
    const nearestId = pool[0] ? pool[0].id : null;

    if (countBadge) {
      const extra = Math.max(0, items.length - top.length);
      countBadge.hidden = extra <= 0;
      countBadge.textContent = `+${extra}`;
    }

    for (const item of top) {
      const info = ddayInfo(item.date);
      const row = div('agenda-row');
      row.dataset.id = item.id || '';
      if (info.past) row.classList.add('past');
      if (item.id === nearestId) row.classList.add('nearest');
      row.setAttribute('aria-label', `${info.label} ${item.title}`);

      const badge = document.createElement('span');
      badge.className = 'dday-badge';
      badge.textContent = info.label;

      const title = document.createElement('span');
      title.className = 'agenda-title';
      title.textContent = item.title;

      const date = document.createElement('span');
      date.className = 'agenda-date';
      date.textContent = compactDate(item.date);

      row.append(badge, title, date, chevronSvg());
      list.appendChild(row);
    }
  }

  async function loadAgenda() {
    try {
      const { data, fromOverride } = await fetchDataJson('agenda');
      const raw = Array.isArray(data) ? data : (Array.isArray(data && data.items) ? data.items : []);
      agendaItems = raw.filter((it) => it && typeof it.title === 'string' && typeof it.date === 'string');
      agendaSample = isSampleData(data, fromOverride);
      agendaLoaded = true;
      renderAgenda();
      updateSampleIndicators();
    } catch (err) {
      console.warn('[desk] agenda load failed', err);
      if (!agendaLoaded && !agendaItems.length) renderAgenda();
    }
  }

  function agendaQuestion(item) {
    if (item && typeof item.prompt === 'string' && item.prompt.trim()) return item.prompt.trim();
    return `"${item.title}" 관련해서 지금 챙겨야 할 것 다시 한번 정리해 줘`;
  }

  function updateSampleIndicators() {
    const mode = $('buddyMode');
    if (mode) {
      mode.textContent = agendaSample ? 'SAMPLE' : 'LIVE';
      mode.classList.toggle('sample', agendaSample);
      mode.title = agendaSample ? '샘플 데이터' : '개인 URL 연결됨';
    }
    const bp = $('buddyPill');
    if (bp) {
      bp.classList.toggle('is-sample', agendaSample);
      bp.setAttribute('aria-label', `버디 싱크 — 전체 일정 보기 (${agendaSample ? '샘플 데이터' : '개인 URL 연결됨'})`);
    }
    const dataBtnEl = $('dataBtn');
    if (dataBtnEl) {
      const linked = !!(dataSource.agendaUrl || dataSource.statusUrl);
      dataBtnEl.classList.toggle('linked', linked);
      dataBtnEl.setAttribute('aria-pressed', String(linked));
      dataBtnEl.title = linked ? '데이터 연결 · 개인 URL 연결됨' : '데이터 연결 · 지금은 샘플 데이터';
    }
  }

  function openAgendaModal(item) {
    const info = ddayInfo(item.date);
    const head = [pill(info.label), pill('UPCOMING')];
    const body = [];
    const detail = document.createElement('p');
    detail.className = 'modal-detail';
    detail.textContent = item.detail || '추가 메모가 없어요.';
    const date = div('modal-date', `마감 ${formatDateKo(item.date)} · ${info.label}`);
    body.push(detail, date);

    const actions = [];
    if (item.url) {
      actions.push({ label: '링크 열기', href: item.url });
    }
    actions.push({
      label: '피클에 보낼 질문 복사',
      primary: true,
      onClick: () => copyQuestion(agendaQuestion(item)),
    });

    openModal({ head, title: item.title, body, actions });
  }

  function openBuddyModal() {
    const items = sortedAgenda();
    const body = [];
    const p = document.createElement('p');
    p.className = 'modal-detail';
    p.textContent = items.length
      ? '다가오는 일정을 한눈에 정리했어요. 항목을 누르면 자세히 보고, 복사 버튼으로 해당 일정 질문을 바로 복사할 수 있어요.'
      : '불러온 일정이 없어요. agenda.json을 확인해 주세요.';
    body.push(p);

    if (agendaSample) {
      const hint = document.createElement('p');
      hint.className = 'modal-detail';
      hint.textContent = '지금은 샘플 데이터를 표시하고 있어요 · 데이터 연결에서 내 agenda.json URL을 연결할 수 있어요.';
      body.push(hint);
    }

    if (items.length) {
      const list = div('modal-list');
      for (const item of items) {
        const info = ddayInfo(item.date);
        const row = div('modal-list-item');

        const main = document.createElement('button');
        main.type = 'button';
        main.className = 'modal-list-main';
        main.setAttribute('aria-label', `${item.title} 자세히 보기`);
        const badge = document.createElement('span');
        badge.className = 'dday-badge';
        badge.textContent = info.label;
        const text = document.createElement('span');
        text.className = 'agenda-text';
        const b = document.createElement('b');
        b.textContent = item.title;
        const i = document.createElement('i');
        i.textContent = `${formatDateKo(item.date)}${item.detail ? ' · ' + item.detail : ''}`;
        text.append(b, i);
        main.append(badge, text);
        main.addEventListener('click', () => openAgendaModal(item));

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'copy-mini';
        copyBtn.textContent = '질문 복사';
        copyBtn.setAttribute('aria-label', `${item.title} 질문 복사`);
        copyBtn.addEventListener('click', () => {
          copyQuestion(agendaQuestion(item));
        });

        row.append(main, copyBtn);
        list.appendChild(row);
      }
      body.push(list);
    }

    openModal({
      head: [pill('BUDDY SYNC'), pill(agendaSample ? 'SAMPLE' : 'LIVE')],
      title: '오늘의 할 일',
      body,
      actions: [
        { label: '데이터 연결', onClick: openDataModal },
        {
          label: '피클에 보낼 질문 복사',
          primary: true,
          onClick: () => copyQuestion('오늘의 해야 할 일 다시 한번 정리해 줘'),
        },
      ],
    });
  }

  async function copyQuestion(text) {
    const ok = await copyText(text);
    if (ok) {
      toast('질문을 복사했어요 · 피클에 붙여넣어 보세요', 2600);
      closeModal();
    } else {
      toast('복사하지 못했어요. 길게 눌러 직접 복사해 주세요', 2800);
    }
  }

  const agendaCard = $('agendaCard');
  const buddyPill = $('buddyPill');
  if (agendaCard) {
    agendaCard.addEventListener('click', openBuddyModal);
    agendaCard.addEventListener('keydown', (e) => {
      if (e.target !== agendaCard) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openBuddyModal();
      }
    });
  }
  if (buddyPill) {
    buddyPill.addEventListener('click', (e) => {
      e.stopPropagation();
      openBuddyModal();
    });
  }

  /* ---------------------------------------------------------------- stocks */

  let stocks = [];
  let stocksUpdatedAt = '';
  let stocksLoaded = false;

  function isKoreanStock(stock) {
    return stock.currency === 'KRW' || /\.(KS|KQ)$/i.test(String(stock.symbol || ''));
  }

  function formatPrice(stock) {
    const p = Number(stock && stock.price);
    if (!Number.isFinite(p)) return '—';
    if (stock.currency === 'KRW') return '₩' + Math.round(p).toLocaleString('ko-KR');
    return '$' + p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatSignedChange(stock) {
    const c = Number(stock && stock.change);
    if (!Number.isFinite(c)) return '—';
    if (stock.currency === 'KRW') return (c > 0 ? '+' : c < 0 ? '-' : '') + '₩' + Math.round(Math.abs(c)).toLocaleString('ko-KR');
    return (c > 0 ? '+' : c < 0 ? '-' : '') + '$' + Math.abs(c).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatPct(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return '—';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }

  function directionClass(v) {
    const n = Number(v);
    if (!Number.isFinite(n) || Math.abs(n) < 1e-9) return 'flat';
    return n > 0 ? 'up' : 'down';
  }

  function cleanSeries(values) {
    return (Array.isArray(values) ? values : []).map(Number).filter(Number.isFinite);
  }

  function chartInner(values) {
    const vals = cleanSeries(values);
    if (vals.length < 2) {
      return '<line x1="12" y1="66" x2="308" y2="66" stroke="rgba(255,255,255,.25)" stroke-width="1.5" stroke-dasharray="4 5" vector-effect="non-scaling-stroke"/>';
    }
    const w = 320, h = 132, padX = 10, padTop = 16, padBottom = 18;
    const min = Math.min(...vals), max = Math.max(...vals), range = (max - min) || 1;
    const pts = vals.map((v, i) => [
      padX + (i / (vals.length - 1)) * (w - padX * 2),
      padTop + (1 - (v - min) / range) * (h - padTop - padBottom),
    ]);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(' ');
    const last = pts[pts.length - 1];
    const base = (h - padBottom).toFixed(2);
    const area = `${line} L${last[0].toFixed(2)} ${base} L${pts[0][0].toFixed(2)} ${base} Z`;
    const midY = (padTop + (h - padTop - padBottom) / 2).toFixed(2);
    return `<defs>
        <linearGradient id="stockAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ffffff" stop-opacity=".26"/>
          <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="stockLineGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#9aa6ba" stop-opacity=".7"/>
          <stop offset="1" stop-color="#ffffff"/>
        </linearGradient>
      </defs>
      <line x1="${padX}" y1="${base}" x2="${w - padX}" y2="${base}" stroke="rgba(255,255,255,.12)" stroke-width="1" vector-effect="non-scaling-stroke"/>
      <line x1="${padX}" y1="${midY}" x2="${w - padX}" y2="${midY}" stroke="rgba(255,255,255,.07)" stroke-width="1" stroke-dasharray="3 5" vector-effect="non-scaling-stroke"/>
      <path d="${area}" fill="url(#stockAreaGrad)"/>
      <path d="${line}" fill="none" stroke="url(#stockLineGrad)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
      <circle cx="${last[0].toFixed(2)}" cy="${last[1].toFixed(2)}" r="7" fill="rgba(255,255,255,.16)"/>
      <circle cx="${last[0].toFixed(2)}" cy="${last[1].toFixed(2)}" r="3.4" fill="#ffffff"/>`;
  }

  function buildStockCard(stock) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'stock-card';
    card.dataset.symbol = stock.symbol;
    card.setAttribute('aria-label', `${stock.name || stock.symbol} 시세 자세히 보기`);

    const kr = isKoreanStock(stock);
    const name = document.createElement('b');
    name.className = 'stock-name';
    name.textContent = kr ? (stock.name || stock.symbol) : stock.symbol;

    const price = document.createElement('span');
    price.className = 'stock-price';
    price.textContent = formatPrice(stock);

    const pct = document.createElement('span');
    pct.className = 'stock-change ' + directionClass(stock.changePercent);
    pct.textContent = formatPct(stock.changePercent);

    card.append(name, price, pct);
    card.addEventListener('click', () => openStockModal(stock));
    return card;
  }

  function renderStocks() {
    const track = $('tickerTrack');
    if (!track) return;
    // keep the current position (modulo one set) across the 5-minute refresh
    const prevSetW = ticker.setWidth;
    const prevOffset = (tickerMask && prevSetW > 0)
      ? ((tickerMask.scrollLeft % prevSetW) + prevSetW) % prevSetW
      : 0;
    track.innerHTML = '';
    ticker.setWidth = 0;
    $('tickerCount').textContent = String(stocks.length);
    if (!stocks.length) {
      track.appendChild(div('ticker-loading', stocksLoaded ? '표시할 시세가 없어요' : '시세를 불러오지 못했어요'));
      return;
    }
    const makeSet = (setIdx) => {
      const set = div('ticker-set');
      if (setIdx > 0) set.setAttribute('aria-hidden', 'true');
      for (const stock of stocks) {
        const cardEl = buildStockCard(stock);
        if (setIdx > 0) cardEl.tabIndex = -1;
        set.appendChild(cardEl);
      }
      return set;
    };
    // Measure one set, then repeat it enough times that scrollLeft can always rest
    // in the middle copy [S, 2S) — leaving a full set of room to swipe both ways.
    const first = makeSet(0);
    track.appendChild(first);
    const setW = first.getBoundingClientRect().width;
    const viewW = tickerMask ? tickerMask.clientWidth : 0;
    const copies = setW > 0 ? Math.max(3, Math.ceil(viewW / setW) + 2) : 3;
    for (let i = 1; i < copies; i++) track.appendChild(makeSet(i));
    ticker.setWidth = setW;
    if (tickerMask && setW > 0) {
      tickerMask.scrollLeft = setW + (prevSetW > 0 ? prevOffset : 0);
      ticker.pos = tickerMask.scrollLeft;
      ticker.lastAutoAt = performance.now();
    }
  }

  async function loadStocks() {
    try {
      const res = await fetch('./stocks.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('stocks.json HTTP ' + res.status);
      const data = await res.json();
      const raw = Array.isArray(data) ? data : (Array.isArray(data && data.stocks) ? data.stocks : []);
      stocks = raw.filter((s) => s && s.symbol);
      stocksUpdatedAt = (data && data.updatedAt) || '';
      stocksLoaded = true;
      renderStocks();
    } catch (err) {
      console.warn('[desk] stocks load failed', err);
      if (!stocksLoaded && !stocks.length) renderStocks();
    }
  }

  function formatStampKST(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    try {
      const parts = new Intl.DateTimeFormat('ko-KR', {
        timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
      }).formatToParts(d);
      const map = {};
      for (const p of parts) map[p.type] = p.value;
      return `${map.month}.${map.day} ${map.hour}:${map.minute} KST`;
    } catch (_) {
      return d.toISOString();
    }
  }

  function openStockModal(stock) {
    const kr = isKoreanStock(stock);
    const head = [pill('STOCK'), pill(kr ? 'KRX' : 'US')];
    const body = [];
    const vals = cleanSeries(stock.sparkline);

    const priceRow = div('stock-modal-head');
    const left = div();
    const nameLine = div('stock-modal-name', stock.name || String(stock.symbol).split('.')[0]);
    const price = div('stock-modal-price', formatPrice(stock));
    const change = div('stock-modal-change ' + directionClass(stock.changePercent),
      `${formatSignedChange(stock)} (${formatPct(stock.changePercent)})`);
    left.append(nameLine, price, change);
    priceRow.append(left);
    body.push(priceRow);

    const chartWrap = div('stock-chart-wrap');
    const chartSvg = makeSvg('0 0 320 132', chartInner(vals));
    chartSvg.setAttribute('preserveAspectRatio', 'none');
    chartWrap.appendChild(chartSvg);
    body.push(chartWrap);

    const stats = div('stock-stats');
    const statItems = [];
    statItems.push(['전일 종가', formatPrice({ currency: stock.currency, price: stock.previousClose })]);
    if (Number.isFinite(Number(stock.dayLow)) && Number.isFinite(Number(stock.dayHigh))) {
      statItems.push(['당일 범위', `${formatPrice({ currency: stock.currency, price: stock.dayLow })} – ${formatPrice({ currency: stock.currency, price: stock.dayHigh })}`]);
    }
    if (vals.length) {
      statItems.push(['최근 1개월 최저', formatPrice({ currency: stock.currency, price: Math.min(...vals) })]);
      statItems.push(['최근 1개월 최고', formatPrice({ currency: stock.currency, price: Math.max(...vals) })]);
    }
    statItems.push(['업데이트', formatStampKST(stocksUpdatedAt)]);
    statItems.push(['시장', kr ? '한국거래소' : '미국 (Yahoo)']);
    for (const [label, value] of statItems) {
      const cell = div('stock-stat');
      const s = document.createElement('span');
      s.textContent = label;
      const b = document.createElement('b');
      b.textContent = value;
      cell.append(s, b);
      stats.appendChild(cell);
    }
    body.push(stats);

    const symbolCode = String(stock.symbol).split('.')[0];
    const href = kr
      ? `https://finance.naver.com/item/main.naver?code=${encodeURIComponent(symbolCode)}`
      : `https://finance.yahoo.com/quote/${encodeURIComponent(stock.symbol)}`;

    const title = kr
      ? `${stock.name || symbolCode} · ${symbolCode}`
      : `${stock.symbol}${stock.name ? ' · ' + stock.name : ''}`;

    openModal({
      head,
      title,
      body,
      actions: [{ label: kr ? '네이버 금융에서 보기' : 'Yahoo Finance에서 보기', href }],
    });
  }

  /* --------------------------------------- ticker: swipe + auto-scroll strip */

  const tickerMask = $('tickerMask');
  const tickerTrack = $('tickerTrack');

  const TICKER_SPEED = 40;         // px / second
  const TICKER_IDLE_MS = 1500;     // auto-scroll resumes this long after the last interaction
  const TICKER_DRAG_SLOP = 6;      // px of movement before a press is a swipe, not a tap
  const TICKER_REDUCED_MOTION = REDUCED_MOTION;

  const ticker = {
    setWidth: 0,          // width of one .ticker-set = the scroll wrap period
    pos: null,            // float accumulator — iOS Safari rounds fractional scrollLeft writes
    lastFrame: 0,         // rAF timestamp of the previous frame
    lastAutoAt: 0,        // when the marquee itself last wrote scrollLeft
    lastActivity: -1e9,   // when the user last touched / hovered / scrolled / wheeled
    pointer: null,        // active press gesture
    suppressClick: false, // a swipe just ended — swallow the trailing click
    suppressTimer: null,
  };

  function tickerTouch() {
    ticker.lastActivity = performance.now();
  }

  function tickerIsPaused() {
    if (ticker.pointer !== null) return true;
    return performance.now() - ticker.lastActivity < TICKER_IDLE_MS;
  }

  function tickerMeasure() {
    if (!tickerMask || !tickerTrack) return 0;
    const first = tickerTrack.querySelector('.ticker-set');
    const w = first ? first.getBoundingClientRect().width : 0;
    ticker.setWidth = w;
    return w;
  }

  function tickerNormalize() {
    const S = ticker.setWidth;
    if (!tickerMask || S <= 0) return;
    const sl = tickerMask.scrollLeft;
    let wrapped = sl;
    if (sl >= S * 2 || sl < S - 0.5) {
      tickerMask.scrollLeft = ((sl % S) + S) % S + S;
      wrapped = tickerMask.scrollLeft;
      ticker.lastAutoAt = performance.now();
    }
    if (ticker.pos === null || ticker.pos >= S * 2 || ticker.pos < S - 0.5) {
      ticker.pos = wrapped;
    }
  }

  function tickerFrame(now) {
    window.requestAnimationFrame(tickerFrame);
    if (!tickerMask || ticker.setWidth <= 0) { ticker.lastFrame = 0; return; }
    const dt = ticker.lastFrame ? Math.min(0.05, Math.max(0, (now - ticker.lastFrame) / 1000)) : 0;
    ticker.lastFrame = now;

    tickerNormalize();

    if (ticker.pos === null) ticker.pos = tickerMask.scrollLeft;
    if (tickerIsPaused()) ticker.pos = tickerMask.scrollLeft;

    if (dt > 0 && !tickerIsPaused() && !TICKER_REDUCED_MOTION.matches) {
      const S = ticker.setWidth;
      ticker.pos += TICKER_SPEED * dt;
      if (ticker.pos >= S * 2) ticker.pos -= S;
      if (ticker.pos < S) ticker.pos += S;
      const target = Math.round(ticker.pos);
      if (target !== Math.round(tickerMask.scrollLeft)) {
        tickerMask.scrollLeft = target;
        ticker.lastAutoAt = performance.now();
      }
    }
  }
  window.requestAnimationFrame(tickerFrame);

  if (tickerMask) {
    tickerMask.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') tickerTouch();
    });
    tickerMask.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' && ticker.pointer === null) tickerTouch();
    }, { passive: true });

    tickerMask.addEventListener('pointerdown', (e) => {
      ticker.suppressClick = false;
      if (ticker.suppressTimer !== null) { clearTimeout(ticker.suppressTimer); ticker.suppressTimer = null; }
      tickerTouch();
      ticker.pointer = {
        id: e.pointerId,
        type: e.pointerType,
        startX: e.clientX,
        startY: e.clientY,
        startScroll: tickerMask.scrollLeft,
        moved: false,
        captured: false,
      };
    });

    window.addEventListener('pointermove', (e) => {
      const p = ticker.pointer;
      if (!p || e.pointerId !== p.id) return;
      tickerTouch();
      const dx = e.clientX - p.startX;
      if (!p.moved && Math.abs(dx) > TICKER_DRAG_SLOP) {
        p.moved = true;
        ticker.suppressClick = true;
      }
      if (p.type === 'touch') return; // touch pans natively through overflow-x: auto
      if (p.moved || tickerMask.scrollLeft !== p.startScroll) {
        if (!p.captured) {
          p.captured = true;
          try { tickerMask.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
          tickerMask.classList.add('dragging');
        }
        let target = p.startScroll - dx;
        const S = ticker.setWidth;
        if (S > 0) target = ((target % S) + S) % S + S; // wrap into the middle copy — unbounded drag
        tickerMask.scrollLeft = target;
        ticker.pos = tickerMask.scrollLeft;
      }
    }, { passive: true });

    const tickerEndPointer = (e) => {
      const p = ticker.pointer;
      if (!p || e.pointerId !== p.id) return;
      if (p.captured) {
        try { tickerMask.releasePointerCapture(e.pointerId); } catch (_) { /* ignore */ }
        tickerMask.classList.remove('dragging');
      }
      if (!p.moved && (e.type === 'pointercancel' || Math.abs(tickerMask.scrollLeft - p.startScroll) > TICKER_DRAG_SLOP)) {
        p.moved = true;
        ticker.suppressClick = true;
      }
      ticker.pointer = null;
      ticker.pos = tickerMask.scrollLeft;
      tickerTouch();
      if (ticker.suppressClick) {
        if (ticker.suppressTimer !== null) clearTimeout(ticker.suppressTimer);
        ticker.suppressTimer = setTimeout(() => {
          ticker.suppressClick = false;
          ticker.suppressTimer = null;
        }, 60);
      }
    };
    window.addEventListener('pointerup', tickerEndPointer);
    window.addEventListener('pointercancel', tickerEndPointer);

    tickerMask.addEventListener('click', (e) => {
      if (!ticker.suppressClick) return;
      ticker.suppressClick = false;
      if (ticker.suppressTimer !== null) { clearTimeout(ticker.suppressTimer); ticker.suppressTimer = null; }
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    }, true);

    tickerMask.addEventListener('scroll', () => {
      if (performance.now() - ticker.lastAutoAt < 80) return;
      if (ticker.pointer && !ticker.pointer.moved) {
        ticker.pointer.moved = true;
        ticker.suppressClick = true;
      }
      ticker.pos = tickerMask.scrollLeft;
      tickerTouch();
    }, { passive: true });

    tickerMask.addEventListener('wheel', (e) => {
      tickerTouch();
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? tickerMask.clientWidth : 1;
        tickerMask.scrollLeft += e.deltaY * unit;
        ticker.pos = tickerMask.scrollLeft;
        ticker.lastAutoAt = 0;
        e.preventDefault();
      }
    }, { passive: false });

    window.addEventListener('resize', () => {
      if (!tickerTrack) return;
      const S = tickerMeasure();
      if (S <= 0) return;
      const copies = tickerTrack.querySelectorAll('.ticker-set').length;
      const needed = Math.max(3, Math.ceil(tickerMask.clientWidth / S) + 2);
      if (copies < needed) renderStocks();
      tickerNormalize();
    }, { passive: true });
  }

  /* ----------------------------------------------------------------- modal */

  const modalOverlay = $('modalOverlay');
  const modalHead = $('modalHead');
  const modalTitle = $('modalTitle');
  const modalBody = $('modalBody');
  const modalActions = $('modalActions');
  let modalOpen = false;
  let lastFocused = null;

  function openModal({ head = [], title = '', body = [], actions = [] }) {
    if (!modalOpen) lastFocused = document.activeElement;
    modalHead.innerHTML = '';
    for (const node of head) modalHead.appendChild(node);
    modalTitle.textContent = title;
    modalBody.innerHTML = '';
    for (const node of body) modalBody.appendChild(node);
    modalActions.innerHTML = '';
    for (const action of actions) {
      let el;
      if (action.href) {
        el = document.createElement('a');
        el.href = action.href;
        el.target = '_blank';
        el.rel = 'noopener noreferrer';
      } else {
        el = document.createElement('button');
        el.type = 'button';
        el.addEventListener('click', action.onClick || (() => {}));
      }
      el.className = 'glass-btn' + (action.primary ? ' primary' : '');
      el.textContent = action.label;
      const arrow = document.createElementNS(SVG_NS, 'svg');
      arrow.setAttribute('viewBox', '0 0 24 24');
      arrow.setAttribute('aria-hidden', 'true');
      arrow.innerHTML = action.href
        ? '<path d="M14 5h5v5M19 5l-8 8M19 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'
        : '<rect x="8" y="8" width="12" height="12" rx="2.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>';
      el.appendChild(arrow);
      modalActions.appendChild(el);
    }
    modalOverlay.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => modalOverlay.classList.add('open')));
    modalOpen = true;
    document.body.style.overflow = 'hidden';
    $('modalClose').focus({ preventScroll: true });
  }

  function closeModal() {
    if (!modalOpen) return;
    modalOpen = false;
    modalOverlay.classList.remove('open');
    document.body.style.overflow = '';
    setTimeout(() => { if (!modalOpen) modalOverlay.hidden = true; }, 280);
    if (lastFocused && typeof lastFocused.focus === 'function') {
      try { lastFocused.focus({ preventScroll: true }); } catch (_) { /* ignore */ }
    }
  }

  $('modalClose').addEventListener('click', closeModal);
  modalOverlay.addEventListener('click', (e) => {
    if (e.target === modalOverlay) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modalOpen) closeModal();
  });

  /* --------------------------------------------- data connection modal */

  function openDataModal() {
    const body = [];

    const intro = document.createElement('p');
    intro.className = 'modal-detail';
    intro.textContent = '이 기기의 브라우저에만 저장되는 개인 데이터 주소를 연결할 수 있어요. 비워 두면 저장소에 포함된 샘플 데이터를 표시합니다.';
    body.push(intro);

    const state = div('data-state');
    const rows = [
      ['다가오는 일정 (agenda.json)', agendaSample, dataSource.agendaUrl],
      ['AI 사용량 (status.json)', usageSample, dataSource.statusUrl],
    ];
    for (const [label, sample, url] of rows) {
      const row = div('data-state-row');
      const main = div('data-state-main');
      const b = document.createElement('b');
      b.textContent = label;
      const i = document.createElement('i');
      i.textContent = url || ('기본 파일 · ' + (sample ? '샘플 데이터' : '기본 데이터'));
      main.append(b, i);
      const badge = document.createElement('span');
      badge.className = 'data-state-badge' + (sample ? ' sample' : '');
      badge.textContent = sample ? '샘플 데이터' : '개인 URL 연결됨';
      row.append(main, badge);
      state.appendChild(row);
    }
    body.push(state);

    const makeField = (id, label, placeholder, value) => {
      const wrap = div('data-field');
      const lab = document.createElement('label');
      lab.setAttribute('for', id);
      lab.textContent = label;
      const input = document.createElement('input');
      input.type = 'url';
      input.id = id;
      input.className = 'data-input';
      input.placeholder = placeholder;
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.setAttribute('inputmode', 'url');
      input.value = value || '';
      wrap.append(lab, input);
      return wrap;
    };

    body.push(makeField('dataAgendaUrl', 'agenda.json URL', 'https://gist.githubusercontent.com/<user>/<gist-id>/raw/agenda.json', dataSource.agendaUrl));
    body.push(makeField('dataStatusUrl', 'status.json URL', 'https://gist.githubusercontent.com/<user>/<gist-id>/raw/status.json', dataSource.statusUrl));

    const note = document.createElement('p');
    note.className = 'data-note';
    note.textContent = 'GitHub Secret Gist의 Raw URL을 그대로 붙여넣으면 돼요. URL을 아는 사람은 누구나 열 수 있으니 이메일·토큰·전화번호 같은 민감한 정보는 절대 넣지 마세요.';
    body.push(note);

    openModal({
      head: [pill('DATA'), pill('LOCAL')],
      title: '데이터 연결',
      body,
      actions: [
        { label: '저장 및 새로고침', primary: true, onClick: saveDataModal },
        { label: '샘플로 초기화', onClick: resetDataFromModal },
        { label: '닫기', onClick: closeModal },
      ],
    });
  }

  function refreshDataSources() {
    loadAgenda();
    loadUsage();
  }

  function saveDataModal() {
    const agendaEl = $('dataAgendaUrl');
    const statusEl = $('dataStatusUrl');
    const nextAgenda = sanitizeDataUrl(agendaEl ? agendaEl.value : '');
    const nextStatus = sanitizeDataUrl(statusEl ? statusEl.value : '');
    if (nextAgenda === null || nextStatus === null) {
      toast('http(s)로 시작하는 URL만 연결할 수 있어요', 2800);
      return;
    }
    writeStoredDataUrl('agenda', nextAgenda);
    writeStoredDataUrl('status', nextStatus);
    dataSource.agendaUrl = nextAgenda;
    dataSource.statusUrl = nextStatus;
    dataSource.warned.clear();
    closeModal();
    toast('데이터 연결을 저장했어요 · 새로고침 중', 2200);
    refreshDataSources();
  }

  function resetDataFromModal() {
    resetDataSources();
    closeModal();
    toast('샘플 데이터로 초기화했어요', 2200);
    refreshDataSources();
  }

  const dataBtn = $('dataBtn');
  if (dataBtn) dataBtn.addEventListener('click', openDataModal);

  /* --------------------------------------- background mood + night dim */

  const moodBtn = $('moodBtn');
  const nightBtn = $('nightBtn');

  const THEMES = [
    { id: 'silver', label: '모노크롬 실버' },
    { id: 'titanium', label: '다크 티타늄' },
    { id: 'aurora', label: '딥 오로라' },
  ];
  let themeIdx = 0;
  try {
    const savedTheme = localStorage.getItem('desk.theme');
    const found = THEMES.findIndex((t) => t.id === savedTheme);
    if (found >= 0) themeIdx = found;
  } catch (_) { /* ignore */ }

  function applyTheme(announce) {
    const theme = THEMES[themeIdx];
    document.documentElement.dataset.theme = theme.id;
    if (moodBtn) {
      moodBtn.title = `배경 무드: ${theme.label}`;
      moodBtn.setAttribute('aria-label', `배경 무드 전환 (현재: ${theme.label})`);
      moodBtn.setAttribute('aria-pressed', String(theme.id !== 'silver'));
    }
    try { localStorage.setItem('desk.theme', theme.id); } catch (_) { /* ignore */ }
    if (announce) toast(`배경 무드 · ${theme.label}`, 1400);
  }

  if (moodBtn) {
    moodBtn.addEventListener('click', () => {
      themeIdx = (themeIdx + 1) % THEMES.length;
      applyTheme(true);
    });
  }

  const NIGHT_MODES = ['auto', 'on', 'off'];
  let nightMode = 'auto';
  try {
    const savedNight = localStorage.getItem('desk.night');
    if (NIGHT_MODES.includes(savedNight)) nightMode = savedNight;
  } catch (_) { /* ignore */ }

  function kstHour() {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Seoul', hour: '2-digit', hour12: false,
      }).formatToParts(new Date());
      const hourPart = parts.find((p) => p.type === 'hour');
      const h = Number(hourPart ? hourPart.value : NaN);
      if (Number.isFinite(h)) return h === 24 ? 0 : h;
    } catch (_) { /* fall through */ }
    return new Date().getHours();
  }

  function nightActive() {
    if (nightMode === 'on') return true;
    if (nightMode === 'off') return false;
    const h = kstHour();
    return h >= 1 && h < 7;
  }

  function nightLabel() {
    if (nightMode === 'auto') return '자동 (01:00–07:00)';
    return nightMode === 'on' ? '켜짐' : '꺼짐';
  }

  function applyNight(announce) {
    const active = nightActive();
    document.documentElement.dataset.night = String(active);
    if (nightBtn) {
      nightBtn.classList.toggle('on', active);
      nightBtn.setAttribute('aria-pressed', String(active));
      nightBtn.title = `야간 디밍: ${nightLabel()}${active ? ' · 적용 중' : ''}`;
      nightBtn.setAttribute('aria-label', `야간 디밍 전환 (현재: ${nightLabel()})`);
      nightBtn.dataset.mode = nightMode;
    }
    if (announce) toast(`야간 디밍 · ${nightLabel()}${active ? ' · 적용 중' : ''}`, 1500);
  }

  if (nightBtn) {
    nightBtn.addEventListener('click', () => {
      nightMode = NIGHT_MODES[(NIGHT_MODES.indexOf(nightMode) + 1) % NIGHT_MODES.length];
      try { localStorage.setItem('desk.night', nightMode); } catch (_) { /* ignore */ }
      applyNight(true);
    });
  }

  /* --------------------------------------------- wake lock + fullscreen */

  const wakeBtn = $('wakeBtn');
  const fsBtn = $('fsBtn');
  let wakeLock = null;
  let wakeRequested = false;

  function updateWakeUI() {
    if (!wakeBtn) return;
    const active = !!wakeLock;
    wakeBtn.classList.toggle('on', active);
    wakeBtn.setAttribute('aria-pressed', String(active));
    wakeBtn.title = active ? '화면 켜짐 유지 중 · 탭하여 해제' : '화면 켜짐 유지';
  }

  async function acquireWakeLock() {
    if (!('wakeLock' in navigator)) return;
    if (wakeLock) return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => {
        wakeLock = null;
        updateWakeUI();
      });
    } catch (err) {
      console.warn('[desk] wake lock request failed', err);
      wakeLock = null;
    }
    updateWakeUI();
  }

  async function releaseWakeLock() {
    if (!wakeLock) return;
    try { await wakeLock.release(); } catch (_) { /* ignore */ }
    wakeLock = null;
    updateWakeUI();
  }

  if (wakeBtn) {
    wakeBtn.addEventListener('click', () => {
      if (wakeLock) {
        wakeRequested = false;
        releaseWakeLock();
        toast('화면 켜짐 유지 해제', 1400);
      } else {
        wakeRequested = true;
        acquireWakeLock().then(() => {
          toast(wakeLock ? '화면 켜짐 유지 중' : '화면 켜짐 유지를 사용할 수 없어요', 1400);
        });
      }
    });
  }

  // Auto-acquire on the first user interaction
  const autoWake = () => {
    wakeRequested = true;
    acquireWakeLock();
  };
  document.addEventListener('pointerdown', autoWake, { once: true, passive: true });
  document.addEventListener('keydown', autoWake, { once: true });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (wakeRequested) acquireWakeLock();
      if (Date.now() - weatherLastTs > 15 * 60 * 1000) loadWeather();
    }
  });

  function updateFsUI() {
    if (!fsBtn) return;
    const active = !!document.fullscreenElement;
    fsBtn.classList.toggle('on', active);
    fsBtn.setAttribute('aria-pressed', String(active));
    fsBtn.title = active ? '전체화면 종료' : '전체화면';
  }

  if (fsBtn) {
    fsBtn.addEventListener('click', async () => {
      try {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        } else {
          await document.exitFullscreen();
        }
      } catch (err) {
        console.warn('[desk] fullscreen failed', err);
        toast('전체화면을 사용할 수 없어요');
      }
      updateFsUI();
    });
  }
  document.addEventListener('fullscreenchange', updateFsUI);

  /* ---------------------------------------------------------------- service worker */

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('[desk] service worker registration failed', err);
      });
    });
  }

  /* ------------------------------------------------------------------- init */

  function init() {
    applyDataQueryOverrides();

    updateCityUI();
    renderMedia();
    renderAgenda();
    updateSampleIndicators();

    // flip clock
    tickClock();
    setInterval(tickClock, 200);

    // inline timer wheels
    buildWheel(timerEls.wheelMin, 99, timerState.presetMin);
    buildWheel(timerEls.wheelSec, 59, timerState.presetSec);
    timerState.totalMs = (timerState.presetMin * 60 + timerState.presetSec) * 1000;
    timerState.remainingMs = timerState.totalMs;
    updateTimerUI();
    requestAnimationFrame(() => { if (timerState.state === 'idle') syncWheelsToPreset(false); });

    setInterval(() => { if (mediaState.connected) renderMediaProgress(); }, 500);

    loadWeather();
    setInterval(loadWeather, 15 * 60 * 1000);

    lastKstDay = kstDateStr();
    loadAgenda();
    setInterval(loadAgenda, 5 * 60 * 1000);
    setInterval(() => {
      const today = kstDateStr();
      if (today !== lastKstDay) {
        lastKstDay = today;
        renderAgenda();
      }
    }, 30000);

    loadUsage();
    setInterval(loadUsage, 60 * 1000);

    loadStocks();
    setInterval(loadStocks, 5 * 60 * 1000);

    applyTheme(false);
    applyNight(false);
    setInterval(() => {
      const want = String(nightActive());
      if (document.documentElement.dataset.night !== want) applyNight(false);
    }, 30000);

    updateWakeUI();
    updateFsUI();
  }

  init();
})();
