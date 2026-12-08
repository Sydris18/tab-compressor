// Document offscreen : une chaîne audio par onglet capturé.
// source → EQ dialogue (peaking 2,5 kHz) → compresseur → gain de compensation → limiteur → sortie
// Capturer un onglet coupe son son d'origine : c'est cette chaîne qui le rejoue.

let ctx = null;
const chains = new Map(); // tabId → { stream, source, eq, comp, makeup, limiter }

const dbToGain = (db) => Math.pow(10, db / 20);

function getContext() {
  if (!ctx) ctx = new AudioContext();
  return ctx;
}

function setParam(param, value) {
  // Rampe courte pour éviter les clics quand on bouge un curseur
  param.setTargetAtTime(value, ctx.currentTime, 0.02);
}

function applySettings(chain, s) {
  setParam(chain.eq.gain, s.dialogue);
  setParam(chain.comp.threshold, s.threshold);
  setParam(chain.comp.ratio, s.ratio);
  setParam(chain.comp.knee, s.knee);
  setParam(chain.comp.attack, s.attack);
  setParam(chain.comp.release, s.release);
  setParam(chain.makeup.gain, dbToGain(s.makeup));
  // Limiteur « désactivé » = seuil à 0 dBFS avec un ratio neutre
  setParam(chain.limiter.threshold, s.limiter ? -1 : 0);
  setParam(chain.limiter.ratio, s.limiter ? 20 : 1);
}

async function start(tabId, streamId, settings) {
  if (chains.has(tabId)) stop(tabId);

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId } },
    video: false,
  });

  const ac = getContext();
  if (ac.state === 'suspended') await ac.resume();

  const source = ac.createMediaStreamSource(stream);

  const eq = ac.createBiquadFilter();
  eq.type = 'peaking';
  eq.frequency.value = 2500;
  eq.Q.value = 0.8;

  const comp = ac.createDynamicsCompressor();
  const makeup = ac.createGain();

  const limiter = ac.createDynamicsCompressor();
  limiter.knee.value = 0;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.1;

  source.connect(eq).connect(comp).connect(makeup).connect(limiter).connect(ac.destination);

  const chain = { stream, source, eq, comp, makeup, limiter };
  chains.set(tabId, chain);
  applySettings(chain, settings);

  // Fin de capture côté navigateur (onglet fermé, capture révoquée…)
  stream.getAudioTracks()[0].addEventListener('ended', () => {
    if (chains.get(tabId) !== chain) return;
    stop(tabId);
    chrome.runtime.sendMessage({ type: 'ended', tabId });
  });
}

function stop(tabId) {
  const chain = chains.get(tabId);
  if (!chain) return;
  chain.stream.getTracks().forEach((t) => t.stop());
  chain.source.disconnect();
  chain.limiter.disconnect();
  chains.delete(tabId);
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.target !== 'offscreen') return false;

  switch (msg.type) {
    case 'start':
      start(msg.tabId, msg.streamId, msg.settings)
        .then(() => sendResponse({ ok: true }))
        .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
      return true;
    case 'stop':
      stop(msg.tabId);
      sendResponse({ ok: true });
      return false;
    case 'settings':
      for (const chain of chains.values()) applySettings(chain, msg.settings);
      sendResponse({ ok: true });
      return false;
    case 'meter': {
      const chain = chains.get(msg.tabId);
      sendResponse({
        reduction: chain ? chain.comp.reduction : 0,
        limiting: chain ? chain.limiter.reduction : 0,
      });
      return false;
    }
  }
  return false;
});
