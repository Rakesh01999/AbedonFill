import { inspectPage } from '@/autofill/detection/inspector';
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
          try {
            const { plan } = message.payload;

            // Fill only confirmed entries
            // Needs review entries require explicit user approval - never auto-fill
            // Skipped entries are skipped (passwords, CAPTCHA, OTP, payment, etc.)
            const result = writeFillPlan(plan as any);

            sendResponse({
              status: 'fill-completed',
              filled: result.filled,
              needsReview: result.needsReview,
              skipped: result.skipped,
              failed: result.failed,
              failures: result.failures,
              total: plan.length,
            });
          } catch (e) {
            sendResponse({
              status: 'error',
              message: (e as Error).message,
            });
          }
          break;
        }

        case 'EXECUTE_FILL_APPROVED': {
          try {
            const { fillPlan, confirmedIds } = message.payload;

            // Fill only confirmed entries
            // Needs review entries require explicit user approval - never auto-fill
            // Skipped entries are skipped (passwords, CAPTCHA, OTP, payment, etc.)
            const result = writeFillPlan(fillPlan as any);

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
          } catch (e) {
            sendResponse({
              status: 'error',
              message: (e as Error).message,
            });
          }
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