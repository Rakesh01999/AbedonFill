console.log('AbedonFill Background Service Worker initialized');

chrome.runtime.onInstalled.addListener(() => {
  console.log('AbedonFill Extension installed');
});

chrome.runtime.onMessage.addListener(
  (
    message: { action: string; payload?: unknown; tabId?: number },
    _sender: chrome.runtime.MessageSender,
    sendResponse: (response: any) => void,
  ): boolean => {
    if (message.action === 'INJECT_AND_INSPECT') {
      const tabId = message.tabId;
      if (typeof tabId !== 'number') {
        sendResponse({ status: 'error', message: 'Missing tabId' });
        return true;
      }
      handleInjectAndInspect(tabId).then(sendResponse);
      return true; // Keep channel open
    }

    if (message.action === 'GET_FILL_PLAN') {
      const payload = message.payload as
        | { fieldDescriptors: any[]; profile?: any }
        | undefined;
      if (!payload) {
        sendResponse({ status: 'error', message: 'Missing payload' });
        return true;
      }
      handleGetFillPlan(payload).then(sendResponse);
      return true; // Keep channel open
    }

    if (message.action === 'EXECUTE_FILL_APPROVED') {
      const tabId = message.tabId;
      const payload = message.payload as
        | { fillPlan: any; confirmedIds: string[] }
        | undefined;
      if (typeof tabId !== 'number' || !payload) {
        sendResponse({ status: 'error', message: 'Missing tabId or payload' });
        return true;
      }
      handleExecuteFillApproved(tabId, payload).then(sendResponse);
      return true; // Keep channel open
    }

    return false;
  },
);

async function handleInjectAndInspect(tabId: number): Promise<any> {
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

async function handleGetFillPlan(
  payload: { fieldDescriptors: any[]; profile?: any },
): Promise<any> {
  try {
    // Transform field descriptors into MatchResult objects using the matcher
    const { matchAllFields } = await import('@/autofill/matching/matcher');

    // Build MatchResult[] from field descriptors
    const matchResults = matchAllFields(payload.fieldDescriptors);

    // Generate fill plan from the match results and profile data
    // generateFillPlan internally handles confidence classification
    const { generateFillPlan } = await import('@/autofill/engine/fill-plan');

    // Build a combined MatchResult-like object for generateFillPlan
    // The function expects a MatchResult with fieldDescriptor and candidates
    const combinedResult: any = {
      fieldDescriptor: matchResults[0]?.fieldDescriptor || {},
      candidates: matchResults.flatMap((r) => r.candidates),
      ambiguous: matchResults.length > 1,
    };

    const fillPlan = generateFillPlan(combinedResult, payload.profile || {});

    // Determine fill action
    const { determineFillAction } = await import('@/autofill/engine/fill-plan');
    const action = determineFillAction(fillPlan);

    return {
      status: 'fill-plan-generated',
      fillPlan,
      action,
    };
  } catch (e) {
    console.error('Failed to generate fill plan:', e);
    return {
      status: 'error',
      message: (e as Error).message,
    };
  }
}

async function handleExecuteFillApproved(
  tabId: number,
  payload: { fillPlan: any; confirmedIds: string[] },
): Promise<any> {
  try {
    // Send execute command to content script with approved fields
    chrome.tabs.sendMessage(tabId, {
      action: 'EXECUTE_FILL_APPROVED',
      payload,
    });

    return { status: 'fill-initiated' };
  } catch (e) {
    console.error('Failed to execute fill:', e);
    return {
      status: 'error',
      message: (e as Error).message,
    };
  }
}