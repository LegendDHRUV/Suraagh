export const BRANDS = {
  sbi: 'sbi.co.in', hdfcbank: 'hdfcbank.com', icicibank: 'icicibank.com',
  axisbank: 'axisbank.com', paytm: 'paytm.com', phonepe: 'phonepe.com',
  amazon: 'amazon.in', flipkart: 'flipkart.com', irctc: 'irctc.co.in',
  uidai: 'uidai.gov.in', incometax: 'incometax.gov.in', npci: 'npci.org.in',
  jio: 'jio.com', airtel: 'airtel.in', whatsapp: 'whatsapp.com', google: 'google.com'
};

export const SHORTENERS = [
  'bit.ly', 'tinyurl.com', 'cutt.ly', 't.co', 'rb.gy',
  'is.gd', 'shorturl.at', 'goo.gl', 'tiny.cc'
];

const BAD_TLDS = ['xyz', 'top', 'click', 'icu', 'cfd', 'sbs', 'buzz', 'rest', 'monster', 'quest', 'cyou'];

export const RULE_META = {
  otp_pin: { label: 'Asks for OTP, UPI PIN, CVV, or password', en: 'Legitimate banks or buyers never ask for your OTP, UPI PIN, or CVV.', hi: 'Asli bank ya buyer kabhi OTP, UPI PIN ya CVV nahi maangta.' },
  pay_to_receive: { label: 'Asks to scan QR / enter PIN to receive money', en: 'You never need to scan a QR code or enter a UPI PIN to receive money.', hi: 'Paise receive karne ke liye kabhi QR scan ya UPI PIN nahi daalna padta.' },
  advance_fee: { label: 'Upfront fee for job, internship, loan, or prize', en: 'Real jobs and internships do not charge registration or kit fees.', hi: 'Asli job ya internship me registration ya training fee nahi maangi jaati.' },
  kyc_block: { label: 'Claims KYC expired or account/SIM will be blocked', en: 'Verify KYC status only inside your official bank or telecom app.', hi: 'KYC ya SIM block ki baat sirf official app me check karein, link par nahi.' },
  authority_threat: { label: 'Police / customs / TRAI / digital arrest threat', en: 'Police and courts do not conduct "digital arrest" over calls or chat.', hi: 'Police ya CBI phone ya video call par "digital arrest" nahi karti.' },
  prize_lottery: { label: 'Unexpected lottery, KBC, gift, or cashback claim', en: 'Unsolicited prize or lottery messages are classic bait.', hi: 'Bina participate kiye lottery ya prize ka message aam taur par scam hota hai.' },
  task_scam: { label: 'Paid like/subscribe or Telegram daily-earning task', en: 'Part-time "like & earn" Telegram schemes trap victims into paying deposits.', hi: 'Like/subscribe ya Telegram daily-earning tasks aage chal kar paise thagte hain.' },
  urgency: { label: 'Artificial urgency ("expires today", "immediately")', en: 'Scammers rush you so you act before double-checking.', hi: 'Jaldbaazi dikha kar aapko sochne ka mauka nahi diya jata.' },
  shortener: { label: 'Hidden destination via URL shortener', en: 'Shortened links hide the real domain until expanded.', hi: 'Short link asli website ka naam chhupata hai.' },
  bad_tld: { label: 'Link uses high-abuse domain extension', en: 'This domain ending is frequently abused in phishing campaigns.', hi: 'Is domain extension ka istemaal aksar fake sites me hota hai.' },
  ip_link: { label: 'Link points to a raw IP address or uses @ trick', en: 'Official services use verified domain names, not raw IP addresses.', hi: 'Official websites raw IP address ka link nahi bhejti.' },
  punycode: { label: 'Lookalike internationalized (xn--) domain', en: 'Domain uses disguised lookalike characters (punycode).', hi: 'Link me milte-julte nakli akshar (punycode) use kiye gaye hain.' },
  lookalike: { label: 'Domain imitates a well-known brand', en: 'Domain spelling closely mimics a trusted brand without being official.', hi: 'Website ka naam kisi bade brand ki nakal lag raha hai.' },
  many_subdomains: { label: 'Suspiciously deep subdomain structure', en: 'Extra subdomains are often used to disguise an unrelated domain.', hi: 'Fake links me brand ka naam subdomain me daal kar dhoka diya jata hai.' },
  free_mail_hr: { label: 'Job/internship offer from personal free email', en: 'Company hiring from a free personal email address is a strong red flag.', hi: 'Badi company ka offer personal Gmail/Yahoo id se aana risky hai.' },
  apk_download: { label: 'Asks to install APK or remote-control app', en: 'Never install unknown APK files or AnyDesk/TeamViewer for "support".', hi: 'Kisi ke kehne par APK ya AnyDesk/TeamViewer install na karein.' },
  fake_support: { label: 'Unverified customer care phone number in message', en: 'Use only helpline numbers listed inside the official app or website.', hi: 'Message me diye helpline number par call na karein, official app dekhein.' }
};

function lev(a, b) {
  const m = Array.from({ length: b.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= a.length; j++) m[0][j] = j;
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      m[i][j] = b[i - 1] === a[j - 1]
        ? m[i - 1][j - 1]
        : Math.min(m[i - 1][j - 1], m[i][j - 1], m[i - 1][j]) + 1;
    }
  }
  return m[b.length][a.length];
}

const deleet = s => s.replace(/0/g, 'o').replace(/1/g, 'l').replace(/3/g, 'e').replace(/5/g, 's').replace(/rn/g, 'm');

const TWO_LEVEL = ['co', 'com', 'org', 'net', 'gov', 'ac', 'nic', 'edu'];
function splitHost(host) {
  const p = host.split('.');
  const second = p[p.length - 2] || '';
  const twoLevel = p.length >= 3 && (p[p.length - 1] || '').length === 2 && TWO_LEVEL.includes(second);
  const n = twoLevel ? 3 : 2;
  return { name: p[p.length - n] || '', base: p.slice(-n).join('.'), rest: p.slice(0, -n) };
}

export function checkDomain(host, hits) {
  host = host.toLowerCase().replace(/^www\./, '');
  const parts = host.split('.');
  const tld = parts[parts.length - 1] || '';
  const sld = parts[parts.length - 2] || '';

  if (SHORTENERS.includes(host)) hits.push(['shortener', host, 12]);
  if (BAD_TLDS.includes(tld)) hits.push(['bad_tld', '.' + tld, 15]);
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) hits.push(['ip_link', host, 25]);
  if (host.startsWith('xn--') || host.includes('.xn--')) hits.push(['punycode', host, 25]);
  if (parts.length > 4) hits.push(['many_subdomains', host, 15]);

  const { name, base, rest } = splitHost(host);
  for (const [brand, real] of Object.entries(BRANDS)) {
    if (host === real || host.endsWith('.' + real) || base === real) continue;
    if (name === brand) continue; // same brand, other country site (amazon.com, google.co.in)
    const close = name.length >= 4 && (() => { const d = lev(deleet(name), brand); return d > 0 && d <= 2; })();
    const stuffed = name.split('-').includes(brand) || rest.includes(brand);
    if (close || stuffed) hits.push(['lookalike', `${host} ~ ${real}`, 35]);
  }
}

const RULE_META_EXTRA = {
  digital_arrest: 'Fake police or agency threat',
  kyc_link: 'Account-block threat that pushes you to act',
  collect_pin: 'Asks for UPI PIN, collect approval or remote access',
  fee_to_get: 'Asks for money before giving you something',
  task_offer: 'Offers easy money for likes, reviews or tasks',
  prize_click: 'Prize message asking you to click or claim'
};

const TEXT_RULES = [
  ['digital_arrest', 55, /(aadhaar|pan|parcel|sim|mobile number|your name).{0,120}(arrest|warrant|money laundering|drug|illegal|police|fraud complaint)|digital arrest|arrest warrant/i],
  ['kyc_link', 55, /(kyc|pan|account|netbanking|wallet|card|sim|fastag|connection).{0,100}(block|suspend|expir|terminat|disconnect|blacklist|hold|not linked|pending).{0,140}(http|www\.|bit\.ly|call|pay|cvv|update|verify)/i],
  ['collect_pin', 55, /(upi pin|collect request|anydesk|scan qr|approve upi)/i],
  ['kyc_link', 55, /(blocked|suspended|deactivated|closed|disconnected|restricted|frozen)[\s\S]{0,160}(re-?verify|update|share|confirm|submit)[\s\S]{0,60}(otp|pan|cvv|pin|kyc|password|aadhaar)/i],
  ['kyc_link', 55, /(will be|has been|is)\s+(blocked|suspended|deactivated|closed|disconnected|frozen)[\s\S]{0,160}(https?:\/\/|www\.|bit\.ly|click)/i],
  ['fee_to_get', 55, /(won|winner|selected|prize|lottery|jackpot|lucky draw)[\s\S]{0,200}\b(pay|send|transfer|deposit)\b.{0,30}(rs\.?|₹|inr|\$)\s?\d/i],
  ['fee_to_get', 55, /\b(pay|transfer|deposit|send)\b.{0,30}(rs\.?|₹|inr)\s?[\d,]+.{0,60}(refundable|training|kit|registration|security|tax|tds|gst|customs)/i],
  ['fee_to_get', 55, /(intern|internship|offer letter|job|seat|joining)[\s\S]{0,160}(rs\.?|₹|inr)\s?[\d,]+.{0,40}(fee|deposit|charge)/i],
  ['prize_click', 35, /(won|winner|selected for|lottery|jackpot|lucky draw)[\s\S]{0,200}(https?:\/\/|bit\.ly|click|claim|email)/i],
  ['task_offer', 55, /(per|every)\s+(like|review|rating|task|video)[\s\S]{0,120}(https?:\/\/|wa\.me|t\.me|whatsapp|telegram|daily|guaranteed)/i],
  ['authority_threat', 55, /(police|cyber (cell|wing)|cbi|customs|narcotics|courier|dhl|fedex)[\s\S]{0,180}(do not (disclose|disconnect|tell)|illegal (drugs|narcotics)|narcotics|fir has been)/i],
  ['kyc_link', 55, /(electricity|power|gas)[\s\S]{0,60}(disconnect|cut)[\s\S]{0,120}(call|\d{10})/i],
  ['fee_to_get', 55, /(new number|phone (is )?(broken|lost))[\s\S]{0,160}(send|pay|transfer)[\s\S]{0,20}(rs\.?|₹|inr|money)/i],
  ['fee_to_get', 55, /^(?![\s\S]*(do not|don't|never) pay)(?=[\s\S]*\bkyc\b)[\s\S]*\bpay\b.{0,20}(rs\.?|₹|inr)\s?\d/i],
  ['fee_to_get', 55, /(pay|send|deposit|invest)\b.{0,60}(rs\.?|₹)\s?[\d,]+.{0,100}(fee|charge|deposit|claim|release|prize|offer letter|confirm|withdraw)/i],
  ['task_offer', 55, /(telegram|whatsapp).{0,100}(task|daily|earn|payout|profit)|(task|earn|daily|work from home|part.?time).{0,140}(telegram|t\.me|@\w+)/i],
  ['pay_to_receive', 60, /(scan|enter\s*pin|approve|accept).{0,45}(to receive|get money|collect request|refund|credit)/i],
  ['advance_fee', 35, /(registration|training|kit|security|processing|verification)\s*(fee|charge|deposit).{0,45}(job|intern|offer|loan|prize|refundable)|(pay|deposit).{0,25}(₹|rs\.?|inr)\s?\d+.{0,45}(confirm|joining|interview|offer)/i],
  ['kyc_block', 25, /kyc.{0,30}(expire|update|pending|block|suspend)|(account|sim|card).{0,25}(block|suspend|disconnect)/i],
  ['authority_threat', 35, /(digital arrest|cbi|customs|narcotics|trai|police).{0,60}(parcel|case|arrest|fir|illegal|drugs)/i],
  ['prize_lottery', 25, /(lottery|lucky draw|kbc|you (have )?won|congratulations.{0,30}(won|selected)|claim.{0,20}cashback)/i],
  ['task_scam', 30, /(per task|like and subscribe|telegram.{0,30}(earn|task)|earn.{0,20}₹?\s?\d{3,}.{0,20}(daily|per day|from home))/i],
  ['urgency', 10, /(within\s*\d+\s*(hours|hrs|minutes)|last chance|immediately|expires?\s*today|urgent action)/i],
  ['apk_download', 35, /(\.apk\b|install.{0,25}(anydesk|teamviewer|quicksupport|rustdesk))/i],
  ['fake_support', 20, /(call|contact).{0,25}(customer care|support|helpline).{0,25}\+?\d[\d\s-]{8,}/i]
];

export function analyze(text, urls = []) {
  const src = String(text || '');
  const hits = [];

  // False-positive guard: genuine bank SMS says "do not share OTP".
  const asksOtp = /(share|send|tell|enter|give|forward).{0,25}(otp|upi\s*pin|cvv|atm\s*pin|password)/i.exec(src);
  const negatedOtp = /(do\s*not|don'?t|never)\s+(share|send|tell|give|forward).{0,25}(otp|pin|cvv|password)/i.test(src);
  if (asksOtp && !negatedOtp) hits.push(['otp_pin', asksOtp[0].slice(0, 60), 40]);

  for (const [id, weight, re] of TEXT_RULES) {
    const m = (id === 'collect_pin' ? src.replace(/\b(never|do not|don'?t)\s+share[^.!\n]*/gi, '') : src).match(re);
    if (m) hits.push([id, m[0].slice(0, 60), weight]);
  }

  const wire = /(aadhaar|pan|sim|parcel|account).{0,40}(misused|money laundering|illegal)|(cbi|police|court|customs|enforcement).{0,60}(verification order|wire|transfer|deposit)/i.exec(src);
  if (wire) hits.push(['authority_threat', wire[0].slice(0, 60), 55]);
  const pin = /scan.{0,30}(qr|code).{0,40}(enter|type).{0,15}pin/i.exec(src);
  if (pin) hits.push(['pay_to_receive', pin[0].slice(0, 60), 55]);

  for (const rawUrl of urls) {
    try {
      const u = new URL(rawUrl.startsWith('http') ? rawUrl : 'https://' + rawUrl);
      if (u.username || u.port) hits.push(['ip_link', rawUrl.slice(0, 60), 25]);
      checkDomain(u.hostname, hits);
    } catch {}
  }

  if (/(offer letter|hiring|vacancy|intern)/i.test(src) && /@(gmail|yahoo|outlook|hotmail)\./i.test(src)) {
    hits.push(['free_mail_hr', 'personal email used in job offer', 15]);
  }

  const best = new Map();
  for (const h of hits) {
    if (!best.has(h[0]) || best.get(h[0])[2] < h[2]) best.set(h[0], h);
  }
  const list = [...best.values()].sort((a, b) => b[2] - a[2]);
  const score = Math.min(100, list.reduce((sum, h) => sum + h[2], 0));
  const level = score >= 60 ? 'high' : score >= 30 ? 'suspicious' : 'low';

  return {
    score,
    level,
    reasons: list.map(([id, evidence, weight]) => ({
      id,
      label: RULE_META[id]?.label || RULE_META_EXTRA[id] || id,
      evidence,
      weight,
      en: RULE_META[id]?.en || '',
      hi: RULE_META[id]?.hi || ''
    }))
  };
}
