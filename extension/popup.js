document.getElementById("openStudio").addEventListener("click", () => {
  chrome.tabs.create({ url: chrome.runtime.getURL("studio.html") });
  window.close();
});
