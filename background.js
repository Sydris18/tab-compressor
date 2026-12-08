// Service worker : orchestre la capture des onglets et relaie vers le document offscreen,
// seul contexte MV3 capable de faire tourner un AudioContext sur un flux d'onglet.

const DEFAULT_SETTINGS = {
  threshold: -30,  // dB
  ratio: 6,
  knee: 12,        // dB
  attack: 0.005,   // s
  release: 0.25,   // s
  makeup: 9,       // dB
  dialogue: 3,     // dB de boost autour de 2,5 kHz (0 = désactivé)
  limiter: true,
};

async function getSettings() {
  const { settings } = await chrome.storage.local.get('settings');
  return { ...DEFAULT_SETTINGS, ...settings };
}

async function getActiveTabs() {
  const { activeTabs } = await chrome.storage.session.get('activeTabs');
  return activeTabs || [];
}

async function setTabActive(tabId, active) {
  const tabs = new Set(await getActiveTabs());
  active ? tabs.add(tabId) : tabs.delete(tabId);
  await chrome.storage.session.set({ activeTabs: [...tabs] });
  chrome.action.setBadgeText({ tabId, text: active ? 'ON' : '' }).catch(() => {});
  if (active) {
    chrome.action.setBadgeBackgroundColor({ tabId, color: '#f0a830' }).catch(() => {});
    chrome.action.setBadgeTextColor?.({ tabId, color: '#16171a' }).catch(() => {});
  }
  return tabs.size;
}

async function ensureOffscreen() {
  const contexts = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (contexts.length) return;
  await chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['USER_MEDIA'],
    justification: "Traitement audio (compression) du flux capturé de l'onglet",
  });
}

async function closeOffscreenIfIdle() {
  if ((await getActiveTabs()).length) return;
  const contexts = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (contexts.length) await chrome.offscreen.closeDocument();
}

function toOffscreen(msg) {
  return chrome.runtime.sendMessage({ target: 'offscreen', ...msg });
}

async function startTab(tabId, streamId) {
  await ensureOffscreen();
  const settings = await getSettings();
  const res = await toOffscreen({ type: 'start', tabId, streamId, settings });
  if (!res?.ok) throw new Error(res?.error || 'Échec du démarrage');
  await setTabActive(tabId, true);
}

async function stopTab(tabId) {
  if (!(await getActiveTabs()).includes(tabId)) return;
  await toOffscreen({ type: 'stop', tabId }).catch(() => {});
  await setTabActive(tabId, false);
  await closeOffscreenIfIdle();
}

const handlers = {
  async start({ tabId, streamId }) {
    await startTab(tabId, streamId);
    return { ok: true };
  },
  async stop({ tabId }) {
    await stopTab(tabId);
    return { ok: true };
  },
  async status({ tabId }) {
    return { active: (await getActiveTabs()).includes(tabId), settings: await getSettings() };
  },
  async settings({ settings }) {
    await chrome.storage.local.set({ settings });
    if ((await getActiveTabs()).length) await toOffscreen({ type: 'settings', settings });
    return { ok: true };
  },
  async meter({ tabId }) {
    if (!(await getActiveTabs()).includes(tabId)) return { reduction: 0 };
    return toOffscreen({ type: 'meter', tabId });
  },
  // Envoyé par l'offscreen quand le flux s'arrête de lui-même (onglet fermé, capture coupée)
  async ended({ tabId }) {
    await setTabActive(tabId, false);
    await closeOffscreenIfIdle();
    return { ok: true };
  },
  // Envoyé par fullscreen.js : on double le plein écran « dans l'onglet » d'un plein écran fenêtre
  async fullscreen({ on }, sender) {
    const tab = sender.tab;
    if (!tab || !(await getActiveTabs()).includes(tab.id)) return { ok: false };
    const key = `prevState_${tab.windowId}`;
    if (on) {
      const win = await chrome.windows.get(tab.windowId);
      if (win.state === 'fullscreen') return { ok: true };
      await chrome.storage.session.set({ [key]: win.state });
      await chrome.windows.update(tab.windowId, { state: 'fullscreen' });
    } else {
      const { [key]: prev } = await chrome.storage.session.get(key);
      if (!prev) return { ok: true };
      await chrome.storage.session.remove(key);
      await chrome.windows.update(tab.windowId, { state: prev });
    }
    return { ok: true };
  },
};

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.target === 'offscreen') return false;
  const handler = handlers[msg.type];
  if (!handler) return false;
  handler(msg, sender)
    .then(sendResponse)
    .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
  return true;
});

chrome.tabs.onRemoved.addListener((tabId) => {
  stopTab(tabId);
});
