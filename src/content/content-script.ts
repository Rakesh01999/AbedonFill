import { inspectPage, expandRepeatedSections } from '@/autofill/detection/inspector';
import { writeFillPlan } from '@/content/writer';

const ABEDON_READY = '__ABEDON_READY__';

if (!(window as any)[ABEDON_READY]) {
  (window as any)[ABEDON_READY] = true;
  console.log('AbedonFill Content Script injected');

  chrome.runtime.onMessage.addListener(
    (message: any, _sender: any, sendResponse: any): boolean => {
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

        case 'EXECUTE_FILL': {
          const plan = message.payload?.plan ?? [];
          writeFillPlan(plan as any)
            .then((result) => {
              sendResponse({
                status: 'fill-completed',
                filled: result.filled,
                needsReview: result.needsReview,
                skipped: result.skipped,
                failed: result.failed,
                failures: result.failures,
                total: plan.length,
              });
            })
            .catch((e: Error) => sendResponse({ status: 'error', message: e.message }));
          break;
        }

        case 'EXECUTE_FILL_APPROVED': {
          const { fillPlan, confirmedIds } = message.payload;
          writeFillPlan(fillPlan as any)
            .then((result) => {
              sendResponse({
                status: 'fill-completed',
                filled: result.filled,
                needsReview: result.needsReview,
                skipped: result.skipped,
                failed: result.failed,
                failures: result.failures,
                total: fillPlan.length,
                confirmedIds,
              });
            })
            .catch((e: Error) => sendResponse({ status: 'error', message: e.message }));
          break;
        }

        case 'EXPAND_REPEATED_SECTIONS': {
          expandRepeatedSections(message.payload || {})
            .then((counts) => sendResponse({ status: 'expanded', counts }))
            .catch((e: Error) => sendResponse({ status: 'error', message: e.message }));
          break;
        }

        default:
          sendResponse({ status: 'unknown-action' });
      }
      return true;
    },
  );
} else {
  console.log('AbedonFill Content Script already initialized');
}