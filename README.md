# Tab Compressor

Extension Chrome (Manifest V3) qui compresse l'audio d'un onglet : les dialogues remontent, les explosions et jumpscares sont domptés.

*Chrome extension that compresses a tab's audio: dialogue comes up, explosions and jumpscares are tamed.* → **[English installation](#installation-english)**

<p align="center">
  <img src="docs/popup.png" width="320" alt="Aperçu de la popup Tab Compressor : potards, presets et vu-mètres">
</p>

## Le problème

Films et séries en streaming ont souvent une dynamique énorme : on monte le son pour comprendre les dialogues,
puis la première explosion fait sursauter tout le monde. Tab Compressor réduit les sons forts et remonte les faibles,
en direct, dans l'onglet : un seul réglage de volume suffit pour tout le film.

![Sans compression, les dialogues sont inaudibles et les explosions trop fortes ; avec Tab Compressor, tout reste dans une zone d'écoute confortable](docs/problem.png)

## Installation

1. **Télécharger l'extension** : sur cette page, bouton vert **Code** → **Download ZIP**
   (ou directement [tab-compressor-main.zip](https://github.com/Sydris18/tab-compressor/archive/refs/heads/main.zip)),
   puis décompresser le zip. On obtient un dossier `tab-compressor-main`.
   Avec git : `git clone https://github.com/Sydris18/tab-compressor.git`
2. Ranger ce dossier à un endroit définitif (par exemple dans Documents) : Chrome charge l'extension
   depuis ce dossier, s'il est supprimé ou déplacé l'extension disparaît.
3. Ouvrir `chrome://extensions`
4. Activer le **Mode développeur** (en haut à droite)
5. **Charger l'extension non empaquetée** → choisir le dossier qui contient `manifest.json`
6. Épingler l'icône (pièce de puzzle → épingle)

**Mise à jour** : remplacer le contenu du dossier par la nouvelle version (ou `git pull`),
puis cliquer sur ↻ sur la carte de l'extension dans `chrome://extensions`.

## Installation (English)

1. **Download the extension**: on this page, green **Code** button → **Download ZIP**
   (or directly [tab-compressor-main.zip](https://github.com/Sydris18/tab-compressor/archive/refs/heads/main.zip)),
   then extract the zip. You get a `tab-compressor-main` folder.
   With git: `git clone https://github.com/Sydris18/tab-compressor.git`
2. Move this folder to a permanent location (e.g. Documents): Chrome loads the extension
   from this folder, so if it is deleted or moved, the extension disappears.
3. Open `chrome://extensions`
4. Turn on **Developer mode** (top right)
5. Click **Load unpacked** → select the folder that contains `manifest.json`
6. Pin the icon (puzzle piece → pin)

**Usage**: on the movie or series tab, click the icon, then the **⏻** button. The "ON" badge shows the tab is processed.
Presets: LÉGER (light), FILM (default), NUIT (night, for low volume).
Knobs: **drag up / down**, **mouse wheel** or **arrow keys**; **Shift** for fine tuning, **double-click** to reset.

**Update**: replace the folder content with the new version (or `git pull`),
then click ↻ on the extension card in `chrome://extensions`.

## Utilisation

Sur l'onglet du stream, cliquer l'icône → bouton **⏻**. Le badge « ON » indique un onglet traité.

Les réglages se font avec des potards, comme sur une console : **glisser vers le haut / le bas**,
**molette**, **flèches du clavier** ; **Maj** pour un réglage fin, **double-clic** pour revenir à la valeur par défaut.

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

## Licence

[MIT](LICENSE) © 2026 Sydris
