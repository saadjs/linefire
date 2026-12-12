[![Linefire, with the Crossfire arrow on the left and the Rooftop runner on the right](docs/linefire.png)](https://linefire.saad.sh/)

# Linefire

**[Play Linefire](https://linefire.saad.sh/)** on desktop or mobile.

A minimalist 2D browser shooter with two endless modes. Bank shots around cover in [Crossfire](https://linefire.saad.sh/#crossfire) or double jump across a city skyline in [Rooftop](https://linefire.saad.sh/#rooftop).

Download or clone the project and open `index.html` in your browser. Everything runs locally, including the artwork, fonts and synthesized sound effects. No install or build is required.

## How to play

| Mode | Move | Space | Scoring tip |
| --- | --- | --- | --- |
| **1 · Crossfire** | W A S D | Dash | Shots bounce once off cover. A ricochet earns 200 points. |
| **2 · Rooftop** | A D | Jump or double jump | Land on a new roof for 50 points. |

Aim with the mouse and hold the primary button to fire, or use the arrow keys to aim and fire together. Press **Esc** to pause, **R** to restart, **M** to toggle sound and **F** for fullscreen where supported.

Your character starts green. Each hit drains a third of the fill. When the last third pulses red, one more hit ends the run. Every wave adds two enemies, and you recover one health point every third wave, up to three. Best scores are saved in your browser.

## Play on a phone

Open [linefire.saad.sh](https://linefire.saad.sh/) in your phone's browser. Drag on the left to move and on the right to aim and fire. Tap **Dash** or **Jump** for your special move. In Rooftop you can also flick your left thumb upward to jump.

To test local changes from a computer on the same Wi-Fi, run the following with Node.js and open the temporary link it prints on your phone.

```sh
node tools/mobile.mjs
```

The link serves a snapshot of the game. Press **Ctrl+C** to stop sharing. Run the command again for a fresh link after making changes.

**iPhone sound.** Tap a mode with sound enabled and turn up the media volume. On Safari versions that support the [Audio Session API](https://developer.mozilla.org/en-US/docs/Web/API/AudioSession/type), Linefire requests media playback so effects can play in Silent mode. This may pause other media. Use the speaker button to mute the game.

## Development

The game uses Canvas 2D and Web Audio. There are no package dependencies. Run the tests with Node.js.

```sh
node --test
```

To bundle the game into a single HTML file for offline play, run the export command from the project directory.

```sh
node tools/export.mjs > Linefire.html
```

## Deploy to Cloudflare

The [Cloudflare CLI](https://developers.cloudflare.com/cf/projects/) publishes the standalone game as a static asset. For your own deployment, set the Worker name and domain in [cloudflare.config.ts](cloudflare.config.ts) to your own values. Keep only the exported game in `dist/`.

```sh
mkdir -p dist
node tools/export.mjs > dist/index.html
cf deploy dist
```

## Fonts

[Anton](fonts/anton-LICENSE.txt), [Geist](fonts/geist-LICENSE.txt) and [IBM Plex Mono](fonts/plex-mono-LICENSE.txt) are bundled under the SIL Open Font License.
