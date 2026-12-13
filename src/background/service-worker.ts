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
        | { fieldDescriptors: any[]; profile?: any; domain?: string }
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
        | { fillPlan: any; confirmedIds: string; profileId?: string }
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
  payload: { fieldDescriptors: any[]; profile?: any; domain?: string },
): Promise<any> {
  try {
    // Transform field descriptors into MatchResult objects using the matcher
    const { matchAllFields } = await import('@/autofill/matching/matcher');

    // Build MatchResult[] from field descriptors
    const matchResults = matchAllFields(payload.fieldDescriptors);

    // Enhance candidates with adapter-specific field mapping (e.g., Teletalk aliases)
    const { getAdapterForDomain } = await import('@/autofill/adapters/registry');
    const adapter = getAdapterForDomain(payload.domain || '') || null;

    // Build enhanced candidate list using adapter if available
    let enhancedCandidates: any[] = [];
    if (adapter) {
      const profileData = payload.profile || {};
      enhancedCandidates = matchResults.flatMap((r) =>
        r.candidates.map((c: any) =>
          adapter.enhanceMatchCandidate(c, profileData),
        ),
      );
    } else {
      enhancedCandidates = matchResults.flatMap((r) => r.candidates);
    }

    // Generate fill plan from the match results and profile data
    // generateFillPlan internally handles confidence classification
    const { generateFillPlan } = await import('@/autofill/engine/fill-plan');

    // Build a combined MatchResult-like object for generateFillPlan
    // The function expects a MatchResult with fieldDescriptor and candidates
    const combinedResult: any = {
      fieldDescriptor: matchResults[0]?.fieldDescriptor || {},
      candidates: enhancedCandidates,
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
  payload: { fillPlan: any; confirmedIds: string; profileId?: string },
): Promise<any> {
  try {
    // Get the profiles repository to access vault profile data
    const { ProfilesRepository } = await import('@/core/repositories/profiles');
    const profilesRepo = new ProfilesRepository();

    // Set vault key if not already set (will use session storage or default)
    // In production, the vault key would be set when the user unlocks via options
    // For now, try to read the active profile (may fail if vault not unlocked)

    // Get the active (most recently used) profile
    const activeProfile = await profilesRepo.getCurrent();

    let profileData: any = {};
    if (activeProfile && activeProfile.data) {
      profileData = activeProfile.data;
    } else {
      // Try to read a specific profile if profileId provided
      if (payload.profileId) {
        const profile = await profilesRepo.read(payload.profileId);
        if (profile && profile.data) {
          profileData = profile.data;
        }
      }
    }

    // Build enhanced fill plan with profile values
    // The fill plan from generateFillPlan has status classifications;
    // we need to enrich Confirmed/Needs review entries with actual profile values
    const enhancedFillPlan = enhanceFillPlanWithProfile(
      payload.fillPlan,
      profileData,
    );

    // Send execute command to content script with approved fields
    chrome.tabs.sendMessage(tabId, {
      action: 'EXECUTE_FILL_APPROVED',
      payload: {
        fillPlan: enhancedFillPlan,
        confirmedIds: payload.confirmedIds,
      },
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

/** enrichFillPlanWithProfile walks the fill plan and injects profile values.
 *  Confirmed entries get the profile value directly.
 *  Needs review entries keep their status (require user approval).
 *  Skipped entries are left unchanged.
 */
function enhanceFillPlanWithProfile(
  fillPlan: ReadonlyArray<{
    status: 'Confirmed' | 'Needs review' | 'Skipped';
    descriptor?: any;
    value?: string;
    canonical?: string;
  }>,
  profileData: any,
): ReadonlyArray<{
    status: 'Confirmed' | 'Needs review' | 'Skipped';
    descriptor?: any;
    value?: string;
    canonical?: string;
  }> {
    const result = fillPlan.map((entry) => {
      if (entry.status !== 'Confirmed' || !entry.descriptor || !entry.canonical) {
        return entry;
      }

      // Get the value from profile data based on canonical field name
      const profileValue = profileData?.[entry.canonical as keyof any];
      const stringValue =
        typeof profileValue === 'string' ? profileValue : String(profileValue || '');

      // If the entry already has a value, keep it; otherwise use profile value
      const finalValue = stringValue || entry.value || '';

      return {
        ...entry,
        value: finalValue,
      };
    });

    return result;
  }