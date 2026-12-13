import { inspectPage } from '@/autofill/detection/inspector';

const ABEDON_READY = '__ABEDON_READY__';

if (!(window as any)[ABEDON_READY]) {
  (window as any)[ABEDON_READY] = true;
  console.log('AbedonFill Content Script injected');

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    switch (message.action) {
      case 'INSPECT_PAGE': {
        try {
          const fields = inspectPage();
          sendResponse({ status: 'inspected', fields });
        } catch (e) {
          sendResponse({ status: 'error', message: (e as Error).message });
        }
        break;
      }
      case 'EXECUTE_FILL':
        sendResponse({ status: 'filled' });
        break;
    }
    return true;
  });
} else {
  console.log('AbedonFill Content Script already initialized');
}
