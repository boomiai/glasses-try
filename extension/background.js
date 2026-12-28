const MENU_ID = "glasses-try-image";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: "Try these frames with Glasses Try",
      contexts: ["image"],
    });
  });
});

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId !== MENU_ID || !info.srcUrl) return;
  chrome.storage.session.set({ pendingFrame: { url: info.srcUrl, title: info.pageUrl || "" } }, () => {
    chrome.tabs.create({ url: chrome.runtime.getURL("studio.html") });
  });
});
