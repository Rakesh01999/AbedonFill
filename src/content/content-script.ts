console.log('AbedonFill Content Script injected');

// Add listener for messages from service worker
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.action === 'INSPECT_PAGE') {
    // Perform DOM inspection
    sendResponse({ status: 'inspected', fields: [] });
  } else if (message.action === 'EXECUTE_FILL') {
    // Perform form filling
    sendResponse({ status: 'filled' });
  }
  return true; // Keep message channel open
});
