console.log('AbedonFill Background Service Worker initialized');

chrome.runtime.onInstalled.addListener(() => {
  console.log('AbedonFill Extension installed');
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.action === 'INJECT_AND_INSPECT') {
    handleInjectAndInspect(message.tabId).then(sendResponse);
    return true; // Keep channel open
  }
});

async function handleInjectAndInspect(tabId: number) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: false },
      files: ['assets/content.js'],
      world: 'ISOLATED',
    });
    return await chrome.tabs.sendMessage(tabId, { action: 'INSPECT_PAGE' });
  } catch (error) {
    console.error('Injection or inspection failed:', error);
    return { status: 'error', message: String(error) };
  }
}
