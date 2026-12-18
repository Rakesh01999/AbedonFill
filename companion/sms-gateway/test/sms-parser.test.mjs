import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildSimulatedReply, parseTeletalkSms } from '../sms-parser.mjs';

describe('SMS reply parser', () => {
  it('reads a PIN notification and its fee', () => {
    const parsed = parseTeletalkSms(
      "Applicant's Name: SAMPLE APPLICANT, Tk. 220 will be charged as application fee. Your PIN is 12345678. To pay fee type: BPSC YES 12345678 and send to 16222",
    );
    assert.equal(parsed.recognized, true);
    assert.equal(parsed.type, 'PIN_NOTIFICATION');
    assert.equal(parsed.pin, '12345678');
    assert.equal(parsed.fee, '220');
    assert.equal(parsed.applicantName, 'SAMPLE APPLICANT');
    assert.equal(parsed.orgCode, 'BPSC');
    assert.equal(parsed.suggestedReply, 'BPSC YES 12345678');
  });

  it('reads a payment confirmation with user id and password', () => {
    const parsed = parseTeletalkSms(
      'Congratulations! Fee payment completed successfully for BPSC. User ID is SAMPLE01 and Password is Sample#123. Please preserve this for future reference.',
    );
    assert.equal(parsed.recognized, true);
    assert.equal(parsed.type, 'PAYMENT_CONFIRMATION');
    assert.equal(parsed.userId, 'SAMPLE01');
    assert.equal(parsed.password, 'Sample#123');
  });

  it('reads a bare PIN and a balance message', () => {
    assert.equal(parseTeletalkSms('12345678').pin, '12345678');
    const balance = parseTeletalkSms('Your current balance is Tk. 125.50');
    assert.equal(balance.type, 'BALANCE');
    assert.equal(balance.simBalance, '125.50');
  });

  it('does not invent values for unrelated text', () => {
    const parsed = parseTeletalkSms('Hello, your parcel has been delivered.');
    assert.equal(parsed.recognized, false);
    assert.equal(parsed.pin, null);
    assert.equal(parsed.password, null);
  });

  it('builds synthetic replies for the simulator', () => {
    const pin = parseTeletalkSms(buildSimulatedReply({ type: 'pin', pin: '11112222' }));
    assert.equal(pin.pin, '11112222');
    const confirm = parseTeletalkSms(buildSimulatedReply({ type: 'confirmation', userId: 'U1', password: 'P123' }));
    assert.equal(confirm.userId, 'U1');
    assert.equal(confirm.password, 'P123');
  });
});
