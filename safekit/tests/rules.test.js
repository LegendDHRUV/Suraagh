import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../public/js/scam-rules.js';
import { scrub, extractUrls } from '../public/js/scrub.js';
 
test('Flags UPI pay-to-receive scam as suspicious/high', () => {
  const res = analyze('Scan this QR code and enter pin to receive Rs 4500 refund immediately');
  assert.ok(res.score >= 50);
  assert.ok(res.reasons.some(r => r.id === 'pay_to_receive'));
});
 
test('Does NOT false-positive on genuine bank OTP warning SMS', () => {
  const res = analyze('Your HDFC OTP is 839201 for txn of Rs 500. Do not share OTP with anyone.');
  assert.equal(res.score, 0);
  assert.equal(res.level, 'low');
});
 
test('Flags fake internship advance fee from personal Gmail', () => {
  const res = analyze('Congratulations! Internship offer letter ready. Pay registration fee Rs 999 to confirm joining. Contact hr.company@gmail.com');
  assert.ok(res.score >= 50);
});
 
test('Flags brand lookalike domain while allowing real domain', () => {
  const fake = analyze('Update KYC now', extractUrls('https://sbi-kyc-update.xyz/login'));
  assert.ok(fake.reasons.some(r => r.id === 'lookalike'));
  const real = analyze('Visit bank portal', extractUrls('https://onlinesbi.sbi.co.in'));
  assert.ok(!real.reasons.some(r => r.id === 'lookalike'));
});
 
test('Scrubber removes sensitive personal identifiers', () => {
  const out = scrub('Call 9876543210 or mail test@example.com PAN ABCDE1234F');
  assert.ok(out.includes('[PHONE]') && out.includes('[EMAIL]') && out.includes('[PAN]'));
});
