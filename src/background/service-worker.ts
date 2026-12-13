console.log('AbedonFill Background Service Worker initialized');

chrome.runtime.onInstalled.addListener(() => {
  console.log('AbedonFill Extension installed');
});

// Example of how to inject content script on user action
export async function injectContentScript(tabId: number) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['assets/content-script.ts-PQvqp-v5.js'], // This path will need to be dynamic or managed
    });
  } catch (error) {
    console.error('Failed to inject content script:', error);
  }
}
