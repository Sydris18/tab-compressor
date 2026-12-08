const PRESETS = {
  leger: { threshold: -24, ratio: 3, knee: 10, attack: 0.01, release: 0.3, makeup: 5, dialogue: 2, limiter: true },
  film: { threshold: -30, ratio: 6, knee: 12, attack: 0.005, release: 0.25, makeup: 9, dialogue: 3, limiter: true },
  nuit: { threshold: -40, ratio: 12, knee: 6, attack: 0.003, release: 0.2, makeup: 16, dialogue: 4, limiter: true },
};

// [clé, libellé, min, max, pas, format, avancé ?]
const KNOBS = [
  ['threshold', 'SEUIL', -60, 0, 1, (v) => `${v} dB`, false],
  ['ratio', 'RATIO', 1, 20, 0.5, (v) => `${v}:1`, false],
  ['makeup', 'GAIN', 0, 24, 0.5, (v) => `+${v} dB`, false],
  ['dialogue', 'VOIX', 0, 8, 0.5, (v) => (v ? `+${v} dB` : 'off'), false],
  ['knee', 'KNEE', 0, 40, 1, (v) => `${v} dB`, true],
  ['attack', 'ATTAQUE', 0.001, 0.1, 0.001, (v) => `${Math.round(v * 1000)} ms`, true],
  ['release', 'RELÂCHE', 0.05, 1, 0.01, (v) => `${Math.round(v * 1000)} ms`, true],
];

const TITLES = {
  threshold: 'Seuil : niveau à partir duquel le son fort est réduit',
  ratio: 'Ratio : force de la réduction au-dessus du seuil',
  makeup: 'Gain de compensation : remonte le tout (rend les dialogues audibles)',
  dialogue: 'Boost dialogues : présence de la voix vers 2,5 kHz',
  knee: 'Knee : douceur de l’entrée en compression',
  attack: 'Attaque : vitesse de réaction aux pics',
  release: 'Relâchement : vitesse de retour après un pic',
};

const LED_COUNT = 20;
const METER_RANGE = 30; // dB affichés sur toute la barre

const $ = (sel) => document.querySelector(sel);
const send = (msg) => chrome.runtime.sendMessage(msg);

let tabId = null;
let active = false;
let settings = {};
let saveTimer = null;
const knobs = [];

function showError(text) {
  const el = $('#error');
  el.textContent = text || '';
  el.style.display = text ? 'block' : 'none';
}

// ---------- Potards ----------

const SIZE = 52, C = SIZE / 2, R = 21, SWEEP = 270;

function polar(angle) {
  const r = (angle * Math.PI) / 180;
  return [C + R * Math.sin(r), C - R * Math.cos(r)];
}

function arcPath(from, to) {
  if (to - from < 0.5) return '';
  const [x1, y1] = polar(from), [x2, y2] = polar(to);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${R} ${R} 0 ${to - from > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

function createKnob([key, label, min, max, step, fmt, advanced]) {
  const decimals = (String(step).split('.')[1] || '').length;
  const el = document.createElement('div');
  el.className = 'knob';
  el.title = TITLES[key];
  el.innerHTML = `
    <svg width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}" tabindex="0" role="slider"
         aria-label="${label}" aria-valuemin="${min}" aria-valuemax="${max}">
      <path d="${arcPath(-SWEEP / 2, SWEEP / 2)}" fill="none" stroke="#2a2c31" stroke-width="3.5" stroke-linecap="round"/>
      <path class="arc" fill="none" stroke="#f0a830" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="${C}" cy="${C}" r="15" fill="#24262b" stroke="#3a3c42"/>
      <circle cx="${C}" cy="${C}" r="11" fill="none" stroke="#2c2e33"/>
      <line class="ind" x1="${C}" y1="${C - 4}" x2="${C}" y2="${C - 13}" stroke="#f0a830" stroke-width="2.5" stroke-linecap="round"/>
    </svg>
    <div class="name">${label}</div>
    <div class="val"></div>`;
  const svg = el.querySelector('svg');
  const arc = el.querySelector('.arc');
  const ind = el.querySelector('.ind');
  const out = el.querySelector('.val');

  const clamp = (v) => {
    const snapped = Math.round((v - min) / step) * step + min;
    return Number(Math.min(max, Math.max(min, snapped)).toFixed(decimals));
  };

  function draw() {
    const v = settings[key];
    const f = (v - min) / (max - min);
    const angle = -SWEEP / 2 + SWEEP * f;
    arc.setAttribute('d', arcPath(-SWEEP / 2, angle));
    ind.setAttribute('transform', `rotate(${angle.toFixed(2)} ${C} ${C})`);
    out.textContent = fmt(v);
    svg.setAttribute('aria-valuenow', v);
    svg.setAttribute('aria-valuetext', fmt(v));
  }

  function set(v) {
    v = clamp(v);
    if (v === settings[key]) return;
    settings[key] = v;
    onSettingsChanged();
  }

  // Glisser verticalement : 160 px = toute la course, Maj = réglage fin
  let startY = null, startV = 0;
  svg.addEventListener('pointerdown', (e) => {
    startY = e.clientY;
    startV = settings[key];
    svg.setPointerCapture(e.pointerId);
    svg.focus();
    el.classList.add('adjusting');
  });
  svg.addEventListener('pointermove', (e) => {
    if (startY === null) return;
    const perPx = ((max - min) / 160) * (e.shiftKey ? 0.2 : 1);
    set(startV + (startY - e.clientY) * perPx);
  });
  const end = () => { startY = null; el.classList.remove('adjusting'); };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);

  svg.addEventListener('wheel', (e) => {
    e.preventDefault();
    const n = e.shiftKey ? 1 : 2;
    set(settings[key] + (e.deltaY < 0 ? n : -n) * step);
  }, { passive: false });

  svg.addEventListener('dblclick', () => set(PRESETS.film[key]));

  svg.addEventListener('keydown', (e) => {
    const n = e.shiftKey ? 5 : 1;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') set(settings[key] + n * step);
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') set(settings[key] - n * step);
    else if (e.key === 'Home') set(min);
    else if (e.key === 'End') set(max);
    else return;
    e.preventDefault();
  });

  knobs.push(draw);
  (advanced ? $('#adv-knobs') : $('#main-knobs')).appendChild(el);
}

// ---------- Vu-mètres ----------

function buildLeds(container) {
  for (let i = 0; i < LED_COUNT; i++) {
    const led = document.createElement('i');
    if (i >= LED_COUNT * 0.75) led.classList.add('hot');
    container.appendChild(led);
  }
}

function setLeds(container, db) {
  const lit = Math.round((Math.min(METER_RANGE, db) / METER_RANGE) * LED_COUNT);
  [...container.children].forEach((led, i) => led.classList.toggle('lit', i < lit));
}

// ---------- Rendu ----------

function render() {
  knobs.forEach((draw) => draw());
  $('#limiter').classList.toggle('on', !!settings.limiter);
  const toggle = $('#toggle');
  toggle.classList.toggle('on', active);
  $('#state').textContent = active ? 'Actif sur cet onglet' : 'Inactif sur cet onglet';
  const match = Object.entries(PRESETS).find(([, p]) =>
    Object.keys(p).every((k) => p[k] === settings[k]));
  document.querySelectorAll('.presets button').forEach((b) =>
    b.classList.toggle('sel', match?.[0] === b.dataset.preset));
  if (!active) {
    setLeds($('#gr'), 0);
    setLeds($('#lim'), 0);
    $('#gr-val').textContent = '0.0 dB';
    $('#lim-val').textContent = '0.0 dB';
  }
}

function onSettingsChanged() {
  render();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => send({ type: 'settings', settings }), 60);
}

async function toggle() {
  const btn = $('#toggle');
  btn.disabled = true;
  showError('');
  try {
    if (active) {
      await send({ type: 'stop', tabId });
      active = false;
    } else {
      const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
      const res = await send({ type: 'start', tabId, streamId });
      if (!res?.ok) throw new Error(res?.error);
      active = true;
    }
  } catch (err) {
    showError(`Impossible de capturer cet onglet : ${err?.message || err}`);
  } finally {
    btn.disabled = false;
    render();
  }
}

async function pollMeter() {
  if (active) {
    const { reduction = 0, limiting = 0 } = (await send({ type: 'meter', tabId })) || {};
    // reduction et limiting sont négatifs (dB de réduction)
    const gr = Math.max(0, -reduction);
    const lim = Math.max(0, -limiting);
    setLeds($('#gr'), gr);
    setLeds($('#lim'), lim);
    $('#gr-val').textContent = `${gr.toFixed(1)} dB`;
    $('#lim-val').textContent = `${lim.toFixed(1)} dB`;
  }
  setTimeout(pollMeter, 80);
}

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  tabId = tab.id;
  const status = await send({ type: 'status', tabId });
  active = status.active;
  settings = status.settings;

  KNOBS.forEach(createKnob);
  buildLeds($('#gr'));
  buildLeds($('#lim'));

  $('#toggle').addEventListener('click', toggle);
  $('#limiter').addEventListener('click', () => {
    settings.limiter = !settings.limiter;
    onSettingsChanged();
  });
  $('#adv-toggle').addEventListener('click', () => {
    const rack = $('#adv-knobs');
    rack.hidden = !rack.hidden;
    $('#adv-toggle').classList.toggle('on', !rack.hidden);
  });
  document.querySelectorAll('.presets button').forEach((b) =>
    b.addEventListener('click', () => {
      settings = { ...PRESETS[b.dataset.preset] };
      onSettingsChanged();
    }));

  if (/^(chrome|edge|about|chrome-extension):/.test(tab.url || '')) {
    $('#toggle').disabled = true;
    showError('Les pages internes du navigateur ne peuvent pas être capturées.');
  }

  render();
  pollMeter();
}

init();
