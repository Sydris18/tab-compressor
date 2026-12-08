// Pendant une capture, Chrome limite le plein écran HTML à la taille de l'onglet.
// On signale chaque entrée/sortie au service worker, qui passe la fenêtre elle-même en plein écran.
// Le fullscreenchange du document principal se déclenche aussi quand c'est une iframe qui passe en plein écran.

document.addEventListener('fullscreenchange', () => {
  chrome.runtime.sendMessage({ type: 'fullscreen', on: !!document.fullscreenElement }).catch(() => {});
});
