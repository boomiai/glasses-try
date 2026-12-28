/* Glasses Try extension studio. Sign-in is the Pollinations device flow. */
(() => {
  "use strict";
  const EDIT_URL = "https://gen.pollinations.ai/v1/images/edits";
  const DEVICE_CODE = "https://enter.pollinations.ai/api/device/code";
  const DEVICE_TOKEN = "https://enter.pollinations.ai/api/device/token";
  const MODEL = "black-forest-labs/flux.2-klein-4b";
  const TOKEN_KEY = "glassesTryToken";

  const $ = (s) => document.querySelector(s);
  let faceData = "";
  let frameData = "";
  let resultData = "";
  let token = "";
  let pollTimer = null;
  let retryAction = null;
  let busy = false;

  class ApiError extends Error {
    constructor(title, message) { super(message); this.title = title; }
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

  async function readDetail(res) {
    try {
      const err = await res.json();
      return (err && (err.error?.message || err.message || err.error)) || "";
    } catch { return ""; }
  }

  function renderAuth(extra) {
    const box = $("#authBox");
    if (token) {
      box.innerHTML = "<span>Connected to Pollinations</span><button type=\"button\" id=\"disconnectBtn\">Disconnect</button>";
      $("#disconnectBtn").onclick = () => {
        token = "";
        chrome.storage.session.remove(TOKEN_KEY);
        renderAuth();
      };
      return;
    }
    box.innerHTML = "<button class=\"primary\" type=\"button\" id=\"connectBtn\">Connect with Pollinations</button>" + (extra || "");
    $("#connectBtn").onclick = startDevice;
  }

  async function startDevice() {
    hideBanner();
    try {
      const res = await fetch(DEVICE_CODE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "usage", models: "image", budget: 1, expiry: 1 }),
      });
      if (!res.ok) throw statusError(res.status, await readDetail(res));
      const data = await res.json();
      const code = data.user_code || "";
      const link = data.verification_uri_complete || data.verification_uri || "https://enter.pollinations.ai/device";
      renderAuth("<span class=\"code\">" + code + "</span><a class=\"primary\" target=\"_blank\" rel=\"noopener\" href=\"" + link + "\">Open Pollinations</a>");
      pollToken(data.device_code, (data.interval || 5) * 1000, Date.now() + (data.expires_in || 1800) * 1000);
    } catch (e) {
      showBanner(e.title || "Could not start sign-in", e.message || String(e), startDevice);
    }
  }

  function pollToken(deviceCode, interval, deadline) {
    if (pollTimer) clearTimeout(pollTimer);
    const tick = async () => {
      if (Date.now() > deadline) {
        showBanner("Sign-in expired", "The device code expired. Connect again.", startDevice);
        return;
      }
      try {
        const res = await fetch(DEVICE_TOKEN, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ device_code: deviceCode }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.access_token) {
          token = data.access_token;
          chrome.storage.session.set({ [TOKEN_KEY]: token });
          renderAuth();
          return;
        }
        const err = data.error || "";
        if (err === "authorization_pending" || err === "slow_down" || res.status === 400) {
          pollTimer = setTimeout(tick, interval + (err === "slow_down" ? 2000 : 0));
          return;
        }
        if (err === "access_denied") {
          showBanner("Sign-in declined", "Pollinations sign-in was declined.", null);
          return;
        }
        pollTimer = setTimeout(tick, interval);
      } catch {
        pollTimer = setTimeout(tick, interval);
      }
    };
    pollTimer = setTimeout(tick, interval);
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

  async function urlToJpeg(url) {
    const res = await fetch(url);
    if (!res.ok) throw new ApiError("Could not load the shop image", "The shop blocked the image. Save it and choose the file instead.");
    const blob = await res.blob();
    return fileToJpeg(blob);
  }

  function showPreview(sel, data) {
    const img = $(sel);
    if (!data) { img.hidden = true; return; }
    img.src = data;
    img.hidden = false;
  }

  async function tryOn(newSeed) {
    if (busy) return;
    if (!token) { showBanner("Not connected", "Connect with Pollinations first. Your own balance or quest credit pays for the preview.", null); return; }
    if (!faceData || !frameData) { showBanner("Two photos needed", "Add your photo and a photo of the frames.", null); return; }
    busy = true;
    hideBanner();
    $("#resultHint").textContent = "Making the preview…";
    const note = $("#noteInput").value.trim();
    const prompt = "Put the eyeglasses or sunglasses from the second image onto the person in the first image. Keep the person's face, hair, expression and background. Match the frames to the face naturally." + (note ? " Note: " + note : "");
    try {
      const res = await fetch(EDIT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({
          model: MODEL,
          prompt,
          image: [{ image_url: faceData }, { image_url: frameData }],
          size: "1024x1024",
          seed: newSeed ? Math.floor(Math.random() * 1e9) : 42,
          response_format: "b64_json",
        }),
      });
      if (!res.ok) throw statusError(res.status, await readDetail(res));
      const data = await res.json();
      const b64 = data?.data?.[0]?.b64_json;
      const url = data?.data?.[0]?.url;
      if (b64) resultData = "data:image/png;base64," + b64;
      else if (url) resultData = url;
      else throw new ApiError("No image returned", "Pollinations did not return an image. Retry.");
      showPreview("#resultPreview", resultData);
      $("#resultHint").textContent = "Preview from " + MODEL + ". A visualisation, not a fit guarantee.";
      $("#againBtn").hidden = false;
      const save = $("#saveBtn");
      save.hidden = false;
      save.href = resultData;
    } catch (e) {
      $("#resultHint").textContent = "The preview appears here. It is a visualisation, not a fit guarantee.";
      showBanner(e.title || "Try-on failed", e.message || String(e), () => tryOn(newSeed));
    } finally {
      busy = false;
    }
  }

  async function loadPending() {
    const stored = await chrome.storage.session.get(["pendingFrame", TOKEN_KEY]);
    if (stored[TOKEN_KEY]) token = stored[TOKEN_KEY];
    renderAuth();
    const pending = stored.pendingFrame;
    if (pending && pending.url) {
      try {
        frameData = await urlToJpeg(pending.url);
        showPreview("#framePreview", frameData);
      } catch (e) {
        showBanner(e.title || "Could not load frames", e.message || String(e), null);
      }
      chrome.storage.session.remove("pendingFrame");
    }
  }

  function bind() {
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

  bind();
  loadPending();
})();
