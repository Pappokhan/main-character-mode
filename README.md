# Main Character Mode

Eight hand-gesture superpowers for your Google Meet camera. Needs Chrome 116 or newer on a computer.

## Install

1. Unzip this folder somewhere you will keep it.
2. Open `chrome://extensions` and switch on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `main-character-mode` folder (the one holding `manifest.json`).
4. The practice page opens. Refresh any Meet tab that was already open.

## Use it in Meet

1. Turn your camera on, and turn off Meet's own blur, backgrounds and filters.
2. Wait for the status to say Ready. Powers and vanishing work straight away: the room behind you is worked out from the live picture.
   For the sharpest result, click the floating mask button, choose **Capture clean background** and step out. It shoots when the room is empty.
3. Make a gesture, pick a power, or use a shortcut. Use any power again to come back.

Without a capture, whatever is hidden behind you (a plant, a chair) is filled in from its surroundings. Keep the camera still after capturing. If you move it or the light changes a lot, capture again.
The background is held in memory only, so capture it again after refreshing the tab.

| Keys | Power | Gesture | How you vanish |
|---|---|---|---|
| Alt+Shift+1 | Optic blast | V sign beside your eyes | Burn away from the eyes outward |
| Alt+Shift+2 | Steel mask | Two fists side by side | Green fire climbs you; the mask goes last |
| Alt+Shift+3 | Portal | Draw a circle with one finger | The portal closes with you inside |
| Alt+Shift+4 | Telepath fade | Fingertip to your temple | Ripple, turn to glass, fade |
| Alt+Shift+5 | Claw slashes | Three fingers up, then swipe | Split into strips that slide apart |
| Alt+Shift+6 | Bifrost | One open palm above your eyes | A rainbow beam pulls you up |
| Alt+Shift+7 | The snap | Snap your fingers | Crumble to ash |
| Alt+Shift+8 | Gold rings | Both open palms | Rings close from head and foot |

Alt+Shift+B captures the background, Alt+Shift+0 returns your normal camera at once, Alt+Shift+M opens the panel. On a Mac, Alt is Option.

## Settings

Set these in the Meet panel or on the practice page; both stay in step.

- **Vanish after each power**: off plays the effect only.
- **Come back**: by using a power, or by itself after 3, 6 or 12 seconds.
- **Gesture hold**: Quick, Normal or Deliberate. Choose Deliberate if you talk with your hands.
- **Switch per power** (practice page): stops that gesture from triggering. Its button and shortcut still work.

While a gesture builds up, a ring fills round the floating button and names the power. Only you see it.

## Update from an earlier version

Replace the old folder with this one, press the reload arrow on the extension's card in `chrome://extensions`, then refresh Meet.

## Privacy

Video is processed on your computer. The extension asks for no network access, its security policy blocks requests to
anywhere but its own files, and it bundles MediaPipe 0.10.21, a release from before usage metrics were added.
The only things saved are your settings and the button's position.

## Tuning

Hold times and thresholds are in `src/gestures.js` (`HOLD`). Durations are in `src/powers.js`. Visuals are in `src/effects.js`.

## Credits

MediaPipe Tasks Vision and its models, Google, Apache 2.0 (`vendor/LICENSE`). Schibsted Grotesk font (`fonts/`).
