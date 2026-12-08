const PRESETS = {
  leger: { threshold: -24, ratio: 3, knee: 10, attack: 0.01, release: 0.3, makeup: 5, dialogue: 2, limiter: true },
  film: { threshold: -30, ratio: 6, knee: 12, attack: 0.005, release: 0.25, makeup: 9, dialogue: 3, limiter: true },
  nuit: { threshold: -40, ratio: 12, knee: 6, attack: 0.003, release: 0.2, makeup: 16, dialogue: 4, limiter: true },
};

// [clé, libellé, min, max, pas, format, avancé ?]
const SLIDERS = [
  ['threshold', 'Seuil', -60, 0, 1, (v) => `${v} dB`, false],
  ['ratio', 'Ratio', 1, 20, 0.5, (v) => `${v}:1`, false],
  ['makeup', 'Gain de compensation', 0, 24, 0.5, (v) => `+${v} dB`, false],
  ['dialogue', 'Boost dialogues', 0, 8, 0.5, (v) => (v ? `+${v} dB` : 'off'), false],
  ['knee', 'Knee', 0, 40, 1, (v) => `${v} dB`, true],
  ['attack', 'Attaque', 0.001, 0.1, 0.001, (v) => `${Math.round(v * 1000)} ms`, true],
  ['release', 'Relâchement', 0.05, 1, 0.01, (v) => `${Math.round(v * 1000)} ms`, true],
];

const $ = (sel) => document.querySelector(sel);
const send = (msg) => chrome.runtime.sendMessage(msg);

let tabId = null;
let active = false;
let settings = {};
let saveTimer = null;

function showError(text) {
  const el = $('#error');
  el.textContent = text || '';
  el.style.display = text ? 'block' : 'none';
}

function buildSliders() {
  for (const [key, label, min, max, step, fmt, advanced] of SLIDERS) {
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML = `<label><span>${label}</span><span></span></label>
      <input type="range" min="${min}" max="${max}" step="${step}">`;
    const input = row.querySelector('input');
    const out = row.querySelector('label span:last-child');
    input.dataset.key = key;
    input.addEventListener('input', () => {
      settings[key] = Number(input.value);
      out.textContent = fmt(settings[key]);
      onSettingsChanged();
    });
    input._render = () => {
      input.value = settings[key];
      out.textContent = fmt(settings[key]);
    };
    (advanced ? $('#adv-sliders') : $('#main-sliders')).appendChild(row);
  }
}

function render() {
  document.querySelectorAll('input[type=range]').forEach((i) => i._render());
  $('#limiter').checked = settings.limiter;
  const toggle = $('#toggle');
  toggle.textContent = active ? 'ON' : 'OFF';
  toggle.classList.toggle('on', active);
  const match = Object.entries(PRESETS).find(([, p]) =>
    Object.keys(p).every((k) => p[k] === settings[k]));
  document.querySelectorAll('.presets button').forEach((b) =>
    b.classList.toggle('sel', match?.[0] === b.dataset.preset));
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
    // reduction est négatif (dB de réduction) ; échelle de la barre : 0 à 30 dB
    const gr = Math.min(30, -reduction);
    const lim = Math.min(30, -limiting);
    $('#gr').style.width = `${(gr / 30) * 100}%`;
    $('#gr-val').textContent = `${gr.toFixed(1)} dB`;
    $('#lim').style.width = `${(lim / 30) * 100}%`;
    $('#lim-val').textContent = `${lim.toFixed(1)} dB`;
  }
  setTimeout(pollMeter, 100);
}

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  tabId = tab.id;
  const status = await send({ type: 'status', tabId });
  active = status.active;
  settings = status.settings;

  buildSliders();
  $('#toggle').addEventListener('click', toggle);
  $('#limiter').addEventListener('change', (e) => {
    settings.limiter = e.target.checked;
    onSettingsChanged();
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
