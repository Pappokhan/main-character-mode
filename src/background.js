const practice = () => chrome.tabs.create({ url: chrome.runtime.getURL('practice/practice.html') });
chrome.action.onClicked.addListener(practice);
chrome.runtime.onInstalled.addListener((d) => { if (d.reason === 'install') practice(); });
chrome.runtime.onMessage.addListener((m) => { if (m === 'practice') practice(); });
