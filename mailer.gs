// Runs in Google Apps Script, signed in as hellosuraagh@gmail.com.
// Project Settings > Script properties: SITE (https://your-site, no slash) and MAIL_KEY.
const TIPS = [
  ['KYC "expiry" messages', 'A message says your account will be blocked today. Do not tap the link. Open your bank app yourself.'],
  ['"Digital arrest" calls', 'No police or agency arrests you over a video call or asks for money to clear your name. Hang up and call 1930.'],
  ['QR codes and UPI PIN', 'You never enter a UPI PIN to receive money. If asked for one, you are paying.'],
  ['Job and internship fees', 'Be very wary of any offer that asks for a registration, stamp or training fee.'],
  ['OTP requests', 'Nobody genuine needs you to read out an OTP, not even your bank.'],
  ['Relative in trouble', 'Voices can be faked. Call your family member back on their saved number before paying.'],
  ['Parcel and courier scares', 'A "stuck parcel" fee link is a common trap. Check on the courier\'s own site.'],
  ['Investment groups', 'Guaranteed high returns in a chat group are a warning sign. Do not deposit.'],
  ['Screen sharing apps', 'Never install an app or share your screen because a caller asked.'],
  ['Sharing your ID', 'Mask the digits and write the purpose on every copy you send.']
];

function daily() {
  const p = PropertiesService.getScriptProperties();
  const day = new Date().getDay();
  let after = p.getProperty('AFTER');
  if (after === null) {
    if (day !== 2 && day !== 5) return; // Tuesday and Friday
    after = '';
    p.setProperty('ISSUE', String(Number(p.getProperty('ISSUE') || -1) + 1));
  }
  const site = p.getProperty('SITE');
  const res = UrlFetchApp.fetch(site + '/api/mail/list', { headers: { 'x-mail-key': p.getProperty('MAIL_KEY') } });
  const waiting = JSON.parse(res.getContentText()).list.filter(x => x.email > after);
  const tip = TIPS[Number(p.getProperty('ISSUE')) % TIPS.length];
  const now = waiting.slice(0, Math.max(0, MailApp.getRemainingDailyQuota() - 5));
  now.forEach(x => {
    try {
      MailApp.sendEmail(x.email, 'Suraagh safety alert: ' + tip[0],
        tip[1] + '\n\nCheck a suspicious message: ' + site + '\nLost money? Call 1930 and your bank at once.\n\nUnsubscribe: ' + x.unsubscribe,
        { name: 'Suraagh' });
    } catch (e) { console.error(e); }
    p.setProperty('AFTER', x.email);
  });
  if (now.length === waiting.length) p.deleteProperty('AFTER');
}

function setup() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('daily').timeBased().everyDays(1).atHour(10).create();
}

function testToMe() {
  MailApp.sendEmail(Session.getActiveUser().getEmail(), 'Suraagh test', TIPS[0][1], { name: 'Suraagh' });
}
