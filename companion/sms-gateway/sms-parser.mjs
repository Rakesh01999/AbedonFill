/**
 * Parser for job-portal SMS replies (Teletalk 16222 style).
 *
 * The parser is deliberately conservative: it only returns values that were
 * clearly present in the message. Nothing is logged anywhere; the caller
 * decides how long the result is kept.
 */

/**
 * @typedef {'PIN_NOTIFICATION'|'PAYMENT_CONFIRMATION'|'BALANCE'|'UNKNOWN'} ParsedSmsType
 *
 * @typedef {Object} ParsedSms
 * @property {boolean} recognized
 * @property {ParsedSmsType} type
 * @property {string|null} pin
 * @property {string|null} fee
 * @property {string|null} applicantName
 * @property {string|null} userId
 * @property {string|null} password
 * @property {string|null} orgCode
 * @property {string|null} suggestedReply
 * @property {string|null} simBalance
 */

/** @returns {ParsedSms} */
export function emptyParsedSms() {
  return {
    recognized: false,
    type: 'UNKNOWN',
    pin: null,
    fee: null,
    applicantName: null,
    userId: null,
    password: null,
    orgCode: null,
    suggestedReply: null,
    simBalance: null,
  };
}

/**
 * @param {string} body
 * @returns {ParsedSms}
 */
export function parseTeletalkSms(body) {
  const result = emptyParsedSms();
  if (!body || typeof body !== 'string') return result;
  const text = body.trim();

  const balanceMatch =
    text.match(/(?:current\s*balance|main\s*balance|balance|acc\s*balance)\s*(?:is|:|=|-)?\s*(?:Tk\.?|BDT)?\s*([0-9]+(?:\.[0-9]{1,2})?)/i) ||
    text.match(/(?:Tk\.?|BDT)\s*([0-9]+(?:\.[0-9]{1,2})?)\s*(?:balance|remaining)/i);
  if (balanceMatch) result.simBalance = balanceMatch[1];

  // A bare numeric message is a PIN notification in the Teletalk workflow.
  if (/^[0-9]{6,10}$/.test(text)) {
    result.recognized = true;
    result.type = 'PIN_NOTIFICATION';
    result.pin = text;
    return result;
  }

  const pinMatch =
    text.match(/(?:PIN\s*(?:is|:|=|-)?|your\s*PIN\s*(?:is|:|=|-)?)\s*([0-9]{6,10})/i) ||
    text.match(/PIN\s*[:= ]*\s*([0-9]{6,10})/i);
  const feeMatch = text.match(/Tk\.?\s*:?\s*([0-9]+(?:\.[0-9]+)?)/i) || text.match(/([0-9]+)\s*Tk/i);
  const nameMatch =
    text.match(/Applicant(?:'s)?\s*Name\s*:\s*([^,\n.]+)/i) ||
    text.match(/^([A-Z\s.-]{3,35}),\s*(?:Tk|Application)/i);
  const payTypeMatch =
    text.match(/type\s*(?:is|:)?\s*([A-Za-z0-9]+\s+YES\s+[0-9]+)/i) ||
    text.match(/([A-Za-z0-9]+\s+YES\s+[0-9]{6,10})/i);
  const userMatch = text.match(/User\s*ID\s*(?:is|:)?\s*([A-Za-z0-9]+)/i);
  const passMatch = text.match(/Password\s*(?:is|:)?\s*([A-Za-z0-9@#$%^&*!]+)/i);

  if (pinMatch) {
    result.recognized = true;
    result.type = 'PIN_NOTIFICATION';
    result.pin = pinMatch[1];
    if (feeMatch) result.fee = feeMatch[1];
    if (nameMatch) result.applicantName = nameMatch[1].trim();
    if (payTypeMatch) {
      const parts = payTypeMatch[1].split(/\s+/);
      if (parts[0]) result.orgCode = parts[0];
      result.suggestedReply = payTypeMatch[1].trim();
    } else if (result.orgCode) {
      result.suggestedReply = `${result.orgCode} YES ${result.pin}`;
    }
  } else if (passMatch) {
    result.recognized = true;
    result.type = 'PAYMENT_CONFIRMATION';
    result.password = passMatch[1];
    if (userMatch) result.userId = userMatch[1];
    if (nameMatch) result.applicantName = nameMatch[1].trim();
  } else if (payTypeMatch) {
    result.recognized = true;
    result.type = 'PIN_NOTIFICATION';
    const parts = payTypeMatch[1].split(/\s+/);
    if (parts[0]) result.orgCode = parts[0];
    if (parts.length >= 3) result.pin = parts[2];
    result.suggestedReply = payTypeMatch[1].trim();
  } else if (result.simBalance) {
    result.recognized = true;
    result.type = 'BALANCE';
  }

  return result;
}

/** True when the parser found any meaningful credential or balance. */
export function parsedHasSecrets(parsed) {
  return !!(parsed && (parsed.pin || parsed.password || parsed.userId || parsed.simBalance));
}

/** Builds a synthetic Teletalk-style reply for the developer simulator. */
export function buildSimulatedReply(input = {}) {
  const type = input.type === 'confirmation' ? 'confirmation' : 'pin';
  const name = String(input.applicantName || 'SAMPLE APPLICANT').slice(0, 60);
  const org = String(input.orgCode || 'BPSC').replace(/[^A-Za-z0-9]/g, '').slice(0, 12) || 'BPSC';
  if (type === 'pin') {
    const pin = String(input.pin || '12345678').replace(/\D/g, '').slice(0, 10) || '12345678';
    return `Applicant's Name: ${name}, Tk. 220 will be charged as application fee. Your PIN is ${pin}. To pay fee type: ${org} YES ${pin} and send to 16222`;
  }
  const userId = String(input.userId || 'SAMPLE01').replace(/[^A-Za-z0-9]/g, '').slice(0, 20) || 'SAMPLE01';
  const password = String(input.password || 'Sample#123').slice(0, 24);
  return `Congratulations! Fee payment completed successfully for ${org}. User ID is ${userId} and Password is ${password}. Please preserve this for future reference.`;
}
