# Tab Compressor

Extension Chrome (Manifest V3) qui compresse l'audio d'un onglet : les dialogues remontent, les explosions et jumpscares sont domptés.

## Installation

1. Ouvrir `chrome://extensions`
2. Activer le **Mode développeur** (en haut à droite)
3. **Charger l'extension non empaquetée** → choisir ce dossier `tab-compressor`
4. Épingler l'icône (pièce de puzzle → épingle)

## Utilisation

Sur l'onglet du stream, cliquer l'icône → **OFF/ON**. Le badge « ON » indique un onglet traité.

- **Presets** : Léger (musique, légère correction), Film (défaut), Nuit (très écrasé, volume bas la nuit)
- **Seuil / Ratio** : à partir de quel niveau et à quel point le son fort est réduit
- **Gain de compensation** : remonte le tout une fois les pics réduits (c'est ce qui rend les dialogues audibles)
- **Boost dialogues** : léger EQ autour de 2,5 kHz (présence de la voix)
- **Limiteur anti-pics** : plafond dur à -1 dBFS, garde-fou contre les pics qui passent quand même
- Les vu-mètres montrent la réduction appliquée en temps réel

Les réglages sont globaux et s'appliquent en direct à tous les onglets actifs.

### Plein écran

Pendant une capture, Chrome limite le plein écran des lecteurs à la taille de l'onglet. `fullscreen.js` (injecté partout, actif seulement sur les onglets ON) détecte l'entrée en plein écran et passe la fenêtre en plein écran ; à la sortie (Échap ou bouton du lecteur), la fenêtre reprend son état précédent. Plus besoin de F11.

## Fonctionnement

`popup` → `chrome.tabCapture.getMediaStreamId` → `background.js` → document offscreen (`offscreen.js`) qui ouvre le flux et le passe dans :

```
source → EQ peaking 2,5 kHz → DynamicsCompressor → Gain → Limiteur → sortie
```

Capturer un onglet coupe son son d'origine ; c'est la chaîne qui le rejoue (d'où la nécessité de laisser l'extension tourner tant qu'elle est ON).

## Limites

- Les pages internes (`chrome://`, Web Store) ne sont pas capturables.
- Recharger l'extension coupe les captures en cours : réactiver sur l'onglet.
- Latence ajoutée de quelques ms, en principe imperceptible.
