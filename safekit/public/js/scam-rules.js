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

const BAD_TLDS = [
  'xyz', 'top', 'click', 'site', 'online',
  'icu', 'cfd', 'sbs', 'buzz', 'rest', 'monster', 'quest', 'cyou'
];

export const RULE_META = {
  otp_pin:          { label: 'Asks for OTP, UPI PIN, CVV, or password', en: 'Legitimate banks or buyers never ask for your OTP, UPI PIN, or CVV.', hi: 'Asli bank ya buyer kabhi OTP, UPI PIN ya CVV nahi maangta.' },
  pay_to_receive:   { label: 'Asks to scan QR / enter PIN to receive money', en: 'You never need to scan a QR code or enter a UPI PIN to receive money.', hi: 'Paise receive karne ke liye kabhi QR scan ya UPI PIN nahi daalna padta.' },
  advance_fee:      { label: 'Upfront fee for job, internship, loan, or prize', en: 'Real jobs and internships do not charge registration or kit fees.', hi: 'Asli job ya internship me registration ya training fee nahi maangi jaati.' },
  kyc_block:        { label: 'Claims KYC expired or account/SIM will be blocked', en: 'Verify KYC status only inside your official bank or telecom app.', hi: 'KYC ya SIM block ki baat sirf official app me check karein, link par nahi.' },
  authority_threat: { label: 'Police / customs / TRAI / digital arrest threat', en: 'Police and courts do not conduct "digital arrest" over calls or chat.', hi: 'Police ya CBI phone ya video call par "digital arrest" nahi karti.' },
  prize_lottery:    { label: 'Unexpected lottery, KBC, gift, or cashback claim', en: 'Unsolicited prize or lottery messages are classic bait.', hi: 'Bina participate kiye lottery ya prize ka message aam taur par scam hota hai.' },
  task_scam:        { label: 'Paid like/subscribe or Telegram daily-earning task', en: 'Part-time "like & earn" Telegram schemes trap victims into paying deposits.', hi: 'Like/subscribe ya Telegram daily-earning tasks aage chal kar paise thagte hain.' },
  urgency:          { label: 'Artificial urgency ("expires today", "immediately")', en: 'Scammers rush you so you act before double-checking.', hi: 'Jaldbaazi dikha kar aapko sochne ka mauka nahi diya jata.' },
  shortener:        { label: 'Hidden destination via URL shortener', en: 'Shortened links hide the real domain until expanded.', hi: 'Short link asli website ka naam chhupata hai.' },
  bad_tld:          { label: 'Link uses high-abuse domain extension', en: 'This domain ending is frequently abused in phishing campaigns.', hi: 'Is domain extension ka istemaal aksar fake sites me hota hai.' },
  ip_link:          { label: 'Link points to a raw IP address or uses @ trick', en: 'Official services use verified domain names, not raw IP addresses.', hi: 'Official websites raw IP address ka link nahi bhejti.' },
  punycode:         { label: 'Lookalike internationalized (xn--) domain', en: 'Domain uses disguised lookalike characters (punycode).', hi: 'Link me milte-julte nakli akshar (punycode) use kiye gaye hain.' },
  lookalike:        { label: 'Domain imitates a well-known brand', en: 'Domain spelling closely mimics a trusted brand without being official.', hi: 'Website ka naam kisi bade brand ki nakal lag raha hai.' },
  many_subdomains:  { label: 'Suspiciously deep subdomain structure', en: 'Extra subdomains are often used to disguise an unrelated domain.', hi: 'Fake links me brand ka naam subdomain me daal kar dhoka diya jata hai.' },
  free_mail_hr:     { label: 'Job/internship offer from personal free email', en: 'Company hiring from a free personal email address is a strong red flag.', hi: 'Badi company ka offer personal Gmail/Yahoo id se aana risky hai.' },
  apk_download:     { label: 'Asks to install APK or remote-control app', en: 'Never install unknown APK files or AnyDesk/TeamViewer for "support".', hi: 'Kisi ke kehne par APK ya AnyDesk/TeamViewer install na karein.' },
  fake_support:     { label: 'Unverified customer care phone number in message', en: 'Use only helpline numbers listed inside the official app or website.', hi: 'Message me diye helpline number par call na karein, official app dekhein.' }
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

function extractUrls(text) {
  const found = new Set();
  for (const m of text.matchAll(/\bhttps?:\/\/[^\s"'<>)\]]+/gi)) {
    found.add(m[0].replace(/[.,;!?]+$/, ''));
  }
  const bareRe = new RegExp(
    `\\b(?:${SHORTENERS.map(s => s.replace(/\./g, '\\.')).join('|')})\\/[^\\s"'<>)\]]+`,
    'gi'
  );
  for (const m of text.matchAll(bareRe)) {
    found.add('https://' + m[0].replace(/[.,;!?]+$/, ''));
  }
  return [...found];
}

export function checkDomain(host, hits) {
  host = host.toLowerCase().replace(/^www\./, '');
  const parts = host.split('.');
  const tld = parts[parts.length - 1] || '';
  const sld = parts[parts.length - 2] || '';

  if (SHORTENERS.includes(host)) hits.push(['shortener', host, 15]);
  if (BAD_TLDS.includes(tld)) hits.push(['bad_tld', '.' + tld, 18]);
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) hits.push(['ip_link', host, 25]);
  if (host.startsWith('xn--') || host.includes('.xn--')) hits.push(['punycode', host, 25]);
  if (parts.length > 4) hits.push(['many_subdomains', host, 15]);

  for (const [brand, real] of Object.entries(BRANDS)) {
    if (host === real || host.endsWith('.' + real)) continue;
    const d = lev(deleet(sld), brand);
    if ((d > 0 && d <= 2 && sld.length >= 4) || (host.includes(brand) && !host.endsWith(real))) {
      hits.push(['lookalike', `${host} ~ ${real}`, 35]);
    }
  }
}

const TEXT_RULES = [
  [
    'pay_to_receive',
    55,
    /(scan.{0,30}qr|approv(?:e|ing)|accept(?:ing)?|tap\s+pay|click\s+pay).{0,55}(to\s+receive|get\s+money|collect\s+(?:request|link)|payment\s+request|upi\s+collect|credit|cashback|refund|verify\s+your\s+bank|return\s+(?:rs\.?|₹))|(enter|put|type|confirm).{0,25}(upi\s*)?pin.{0,35}(to\s+receive|credit|claim|cashback|refund|gets?\s+credited)/i
  ],
  [
    'advance_fee',
    55,
    /(pay|deposit|transfer|send)\s+(?:₹|rs\.?|inr|\$|gbp)\s?\d[\d,]*.{0,65}(fee|charge|deposit|tax|tds|advance|confirm|joining|offer|claim|release|unlock|activation|unfreeze|bail|security|seat|slot|kit|courier|stamp|verification|processing|registration|onboarding|training|customs|noc|file|conversion)|(registration|training|kit|security|processing|verification|onboarding|activation|courier|stamp|release|customs|noc|file|document)\s*(fee|charge|deposit).{0,55}(?:₹|rs\.?|inr|job|intern|offer|loan|prize|refundable|confirm|joining|claim|unlock|letter|seat|lottery|upi)/i
  ],
  [
    'kyc_block',
    50,
    /(e?kyc.{0,35}(expire|update|pending|block|suspend|reject|incomplete)|update.{0,20}(pan|e?kyc)|pending\s+e?kyc|incomplete\s+e?kyc|pan\s+not\s+linked|re-?verify\s+pan|(account|sim|card|connection|number|wallet|fastag|netbanking|mobile\s+banking).{0,35}(block|suspend|disconnect|deactivat|close|freeze|on\s+hold|restrict|blacklist|terminat))/i
  ],
  [
    'authority_threat',
    55,
    /(digital\s+(?:arrest|surveillance|hearing|clearance)|non-?bailable|arrest\s+warrant|money\s+laundering|terror\s+funding|human\s+trafficking|hawala|(?:rbi|government|supreme\s+court).{0,35}(?:safe|verification|audit|escrow)\s*(?:account|locker)|(cbi|customs|narcotics|trai|department\s+of\s+telecom|enforcement\s+directorate|crime\s+branch|cyber\s*(?:crime|cell|wing)|police).{0,80}(parcel|case|arrest|warrant|fir|illegal|drugs|passports?|skype|whatsapp\s+video|video\s+call|disconnect|terminat|noc|seized|fraud\s+complaint))/i
  ],
  [
    'prize_lottery',
    50,
    /(lottery|lucky\s+(?:draw|customer)|bumper\s+(?:draw|winner)|jackpot|festive\s+raffle|spin\s*&\s*win|scratch\s+card\s+winner|grand\s+prize|kbc|you\s+(?:have\s+)?won|number\s+won|order\s+won|email\s+won|won\s+(?:a\s+brand\s+new|(?:₹|rs\.?|inr|\$|gbp)\s?\d)|prize\s+money|claim.{0,20}(?:cashback|prize|reward))/i
  ],
  [
    'task_scam',
    55,
    /(per\s+(?:task|review|like)|prepaid\s+task|merchant\s+task|trial\s+(?:task|bonus)|boosting\s+task|daily\s+online\s+tasks?|like\s+and\s+subscribe|unfreeze\s+your\s+wallet|(?:liking|like|subscrib(?:e|ing)|follow|rat(?:e|ing)|review(?:s|ers)?).{0,40}(?:youtube|instagram|google\s+maps|hotels?|restaurants?|videos?|channels?|reels?|flipkart|amazon)|telegram.{0,50}(?:task|earn|hr|receptionist|manager|tutor|mentor|finance|salary|commission|profit|vip|link)|t\.me\/|earn\s+(?:₹|rs\.?|inr)\s?\d[\d,\s-]*(?:daily|per\s*day|\/day|weekly|per\s*week|from\s*home)|part[- ]?time.{0,45}(?:reviews?|ratings?|tasks?|telegram|daily|home|income))/i
  ],
  [
    'urgency',
    10,
    /(within\s*\d+\s*(?:hours|hrs|minutes|mins)|last\s+chance|immediately|expires?\s*today|urgent\s+action|before\s+midnight|within\s+\d+\s+hour)/i
  ],
  [
    'apk_download',
    50,
    /(\.apk\b|(?:download|install|using)\s+(?:anydesk|teamviewer|quicksupport|rustdesk))/i
  ],
  [
    'fake_support',
    20,
    /(call|contact|whatsapp).{0,30}(customer\s+care|support|helpline|lottery\s+head|manager|claim\s+agent).{0,25}\+?\d[\d\sX-]{7,}/i
  ]
];

const ADVISORY_GUARD = /(rbi\s+kehta\s+hai|be\s+aware\s+of\s+fraud|report\s+cyber\s+fraud|never\s+click\s+unknown\s+links|official\s+.*app|home\s+branch|never\s+asks?\s+for\s+these\s+details)/i;
const DELIVERY_OTP_GUARD = /(doorstep|wishmaster|only\s+(?:at|on)\s+delivery|delivery\s+(?:agent|partner|executive))/i;
const NO_FEE_GUARD = /(no\s+(?:registration\s+)?fee|free\s+of\s+charge)/i;

export function analyze(text, urls = []) {
  const src = String(text || '');
  const hits = [];
  const isAdvisory = ADVISORY_GUARD.test(src);

  const asksOtp = /(share|send|tell|enter|give|forward|verify).{0,25}(otp|upi\s*pin|cvv|atm\s*pin|password)/i.exec(src);
  const negatedOtp = /(do\s*not|don'?t|never)\s+(share|send|tell|give|forward|disclose).{0,25}(otp|pin|cvv|password)/i.test(src);
  if (asksOtp && !negatedOtp && !DELIVERY_OTP_GUARD.test(src)) {
    hits.push(['otp_pin', asksOtp[0].slice(0, 60), 50]);
  }

  for (const [id, weight, re] of TEXT_RULES) {
    if (isAdvisory && (id === 'kyc_block' || id === 'authority_threat')) continue;
    if (id === 'advance_fee' && NO_FEE_GUARD.test(src)) continue;
    const m = src.match(re);
    if (m) hits.push([id, m[0].slice(0, 60), weight]);
  }

  const allUrls = new Set([...urls, ...extractUrls(src)]);
  for (const rawUrl of allUrls) {
    try {
      const u = new URL(rawUrl.startsWith('http') ? rawUrl : 'https://' + rawUrl);
      if (u.username || u.port) hits.push(['ip_link', rawUrl.slice(0, 60), 25]);
      checkDomain(u.hostname, hits);
    } catch {}
  }

  if (/(offer\s+letter|hiring|vacancy|intern|recruitment|shortlisted|selected)/i.test(src) && /@(gmail|yahoo|outlook|hotmail)\./i.test(src)) {
    hits.push(['free_mail_hr', 'personal email used in job offer', 20]);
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
      label: RULE_META[id]?.label || id,
      evidence,
      weight,
      en: RULE_META[id]?.en || '',
      hi: RULE_META[id]?.hi || ''
    }))
  };
}