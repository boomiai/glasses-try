/* Glasses Try landing demo. Sign-in uses polli-connect, with the authorize redirect as fallback. */
(() => {
  "use strict";
  const EDIT_URL = "https://gen.pollinations.ai/v1/images/edits";
  const AUTH_URL = "https://enter.pollinations.ai/authorize";
  const FRAGMENT_KEY = "glasses-try:fragment-key";
  const MODEL = "black-forest-labs/flux.2-klein-4b";
  const $ = (s) => document.querySelector(s);

  let faceData = "";
  let frameData = "";
  let resultData = "";
  let fragmentKey = null;
  let connectEl = null;
  let retryAction = null;
  let busy = false;

  class ApiError extends Error {
    constructor(title, message) { super(message); this.title = title; }
  }

  function readFragmentKey() {
    const hash = location.hash.startsWith("#") ? location.hash.slice(1) : "";
    if (!hash) {
      try { fragmentKey = sessionStorage.getItem(FRAGMENT_KEY); } catch { /* ignore */ }
      return;
    }
    const params = new URLSearchParams(hash);
    const key = params.get("api_key");
    if (key) {
      fragmentKey = key;
      try { sessionStorage.setItem(FRAGMENT_KEY, key); } catch { /* ignore */ }
      history.replaceState(null, "", location.pathname + location.search);
    }
  }
  function apiKey() {
    const widgetKey = connectEl && typeof connectEl.apiKey === "string" ? connectEl.apiKey : null;
    return widgetKey || fragmentKey || null;
  }
  function authorizeUrl() {
    const p = new URLSearchParams({ redirect_uri: location.origin + location.pathname, scope: "usage", models: "image", budget: "1", expiry: "1" });
    return AUTH_URL + "?" + p.toString();
  }

  function showBanner(title, msg, retry) {
    $("#bannerTitle").textContent = title;
    $("#bannerMsg").textContent = msg;
    retryAction = retry || null;
    $("#bannerRetry").hidden = !retry;
    $("#banner").hidden = false;
  }
  function hideBanner() { $("#banner").hidden = true; retryAction = null; }

  function statusError(status, detail) {
    const suffix = detail ? " (" + String(detail).slice(0, 180) + ")" : "";
    if (status === 401) return new ApiError("Sign-in expired", "Pollinations rejected the key (401). Connect again." + suffix);
    if (status === 402) return new ApiError("Not enough balance", "Your balance or approved budget is used up (402)." + suffix);
    if (status === 403) return new ApiError("Not allowed", "Pollinations refused this request (403)." + suffix);
    if (status === 429) return new ApiError("Too many requests", "Pollinations is rate-limiting (429). Wait and retry." + suffix);
    if (status >= 500) return new ApiError("Pollinations server error", "The API returned " + status + "." + suffix);
    return new ApiError("Pollinations error " + status, "The request failed." + suffix);
  }

  function fileToJpeg(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const max = 1024;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", 0.9));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new ApiError("Could not read image", "Choose a JPG, PNG or WebP photo.")); };
      img.src = url;
    });
  }
  function showPreview(sel, data) {
    const img = $(sel);
    img.src = data;
    img.hidden = !data;
  }

  async function tryOn(newSeed) {
    if (busy) return;
    const key = apiKey();
    if (!key) { showBanner("Not connected", "Connect your Pollinations account first. Your own balance or quest credit pays for the preview.", null); return; }
    if (!faceData || !frameData) { showBanner("Two photos needed", "Add your photo and a photo of the frames.", null); return; }
    busy = true;
    hideBanner();
    $("#resultHint").textContent = "Making the preview…";
    const note = $("#noteInput").value.trim();
    const prompt = "Put the eyeglasses or sunglasses from the second image onto the person in the first image. Keep the person's face, hair, expression and background. Match the frames to the face naturally." + (note ? " Note: " + note : "");
    try {
      const res = await fetch(EDIT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
        body: JSON.stringify({
          model: MODEL,
          prompt,
          image: [{ image_url: faceData }, { image_url: frameData }],
          size: "1024x1024",
          seed: newSeed ? Math.floor(Math.random() * 1e9) : 42,
          response_format: "b64_json",
        }),
      });
      if (!res.ok) {
        let detail = "";
        try { const err = await res.json(); detail = err?.error?.message || err?.message || ""; } catch { /* ignore */ }
        throw statusError(res.status, detail);
      }
      const data = await res.json();
      const b64 = data?.data?.[0]?.b64_json;
      const url = data?.data?.[0]?.url;
      if (b64) resultData = "data:image/png;base64," + b64;
      else if (url) resultData = url;
      else throw new ApiError("No image returned", "Pollinations did not return an image. Retry.");
      showPreview("#resultPreview", resultData);
      $("#resultHint").textContent = "Preview from " + MODEL + ". A visualisation, not a fit guarantee.";
      $("#againBtn").hidden = false;
      $("#saveBtn").hidden = false;
      $("#saveBtn").href = resultData;
    } catch (e) {
      $("#resultHint").textContent = "The preview appears here. It is a visualisation, not a fit guarantee.";
      showBanner(e.title || "Try-on failed", e.message || String(e), () => tryOn(newSeed));
    } finally {
      busy = false;
    }
  }

  function init() {
    readFragmentKey();
    connectEl = document.querySelector("polli-connect");
    const fallback = $("#fallbackConnect");
    fallback.href = authorizeUrl();
    const checkWidget = () => {
      const defined = !!customElements.get("polli-connect");
      fallback.hidden = defined;
      if (connectEl) connectEl.hidden = !defined;
    };
    customElements.whenDefined("polli-connect").then(checkWidget);
    setTimeout(checkWidget, 6000);
    $("#faceFile").addEventListener("change", async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      try { faceData = await fileToJpeg(f); showPreview("#facePreview", faceData); }
      catch (err) { showBanner(err.title || "Photo error", err.message, null); }
    });
    $("#frameFile").addEventListener("change", async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      try { frameData = await fileToJpeg(f); showPreview("#framePreview", frameData); }
      catch (err) { showBanner(err.title || "Photo error", err.message, null); }
    });
    $("#tryBtn").addEventListener("click", () => tryOn(false));
    $("#againBtn").addEventListener("click", () => tryOn(true));
    $("#bannerRetry").addEventListener("click", () => { const fn = retryAction; hideBanner(); if (fn) fn(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
