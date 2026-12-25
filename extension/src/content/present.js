// Runs on SkinROI's own pages only and tells them that the extension is
// installed in this browser, and which version (src/utils/extension.js on the
// site reads it). It reads nothing from the page and sends nothing.
document.documentElement.dataset.skinroiExtension = chrome.runtime.getManifest().version;
