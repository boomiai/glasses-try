[![Made with pollinations.ai](https://raw.githubusercontent.com/pollinations/pollinations/main/packages/ui/src/brand/badge-made-with.svg)](https://pollinations.ai/?ref=badge)

# Glasses Try

**Live demo and install page:** https://boomiai.github.io/glasses-try/

Try glasses or sunglasses on your own photo before you buy. Glasses Try is a Manifest V3 extension for Chrome, Edge and Brave, plus a web demo on the same page. Right-click a glasses photo on a shop page and choose **Try these frames with Glasses Try**. The fitting mirror opens with that image. Add a front-facing photo of yourself, connect Pollinations, and image editing places the frames on your face.

This is eyewear, not clothing or furniture. The preview is a visualisation, not a fit or sizing guarantee.

## Install

1. Download [glasses-try-extension.zip](https://boomiai.github.io/glasses-try/glasses-try-extension.zip) and unzip it, or use the `extension/` folder from this repository.
2. Open `chrome://extensions`, turn on **Developer mode**, and click **Load unpacked**.
3. Choose the unzipped folder, the one that contains `manifest.json`.
4. Right-click a glasses image and choose **Try these frames with Glasses Try**.

## Pollinations

- **Extension sign-in:** the device flow Pollinations documents for extensions. A `chrome-extension://` URL cannot be an OAuth redirect. The fitting mirror requests a device code from `POST https://enter.pollinations.ai/api/device/code` with `scope=usage`, `models=image`, `budget=1` and `expiry=1`, shows the user code, and polls `POST https://enter.pollinations.ai/api/device/token`. The scoped key is kept in `chrome.storage.session`. There is no API-key paste field.
- **Web demo sign-in:** the official `<polli-connect>` widget (`budget="1" expiry="1" models="image" permissions="usage"`), with the authorize redirect if the widget cannot load.
- **Try-on:** `POST https://gen.pollinations.ai/v1/images/edits` with your photo as the first image and the frames as the second, `response_format: "b64_json"`.
- **Model:** `black-forest-labs/flux.2-klein-4b`, checked as `paid_only: false` on 2026-12-29, and it supports image edits.

Built for Pollinations quest [#23943 — Try it on before you buy](https://github.com/pollinations/pollinations/issues/23943).

## Files

- `index.html`, `styles.css`, `app.js`: GitHub Pages landing page, live demo, install steps, badge
- `extension/`: Manifest V3 extension
- `glasses-try-extension.zip`: the same extension, zipped for download
- `screenshot.png`, `LICENSE` (MIT)
