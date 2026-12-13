const ABEDON_READY = '__ABEDON_READY__';

if (!(window as any)[ABEDON_READY]) {
  (window as any)[ABEDON_READY] = true;
  console.log('AbedonFill Content Script injected');

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    switch (message.action) {
      case 'INSPECT_PAGE':
        sendResponse({ status: 'inspected', fields: [] });
        break;
      case 'EXECUTE_FILL':
        sendResponse({ status: 'filled' });
        break;
    }
    return true;
  });
} else {
  console.log('AbedonFill Content Script already initialized');
}
