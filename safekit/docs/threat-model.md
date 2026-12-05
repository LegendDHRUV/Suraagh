# Threat Model

## Security Goals
1. **Zero-knowledge ID sharing:** The server never sees raw ID photos or decryption keys.
2. **Metadata hygiene:** Exported images strip EXIF and GPS tags locally before leaving the browser.
3. **Abuse resistance:** Public Worker endpoints resist bot spam, SSRF, and storage exhaustion.

## Threat Matrix

| Component | Threat | Attack Vector | Mitigation in SafeKit | Residual Risk |
| :--- | :--- | :--- | :--- | :--- |
| **ID Shield (Client)** | Server breach exposes ID photos | Attacker compromises Cloudflare D1 or Worker logs | Canvas redaction and AES-GCM encryption run locally in browser; key stays in URL `#fragment` (never sent to server) | Compromised frontend script or XSS could intercept plaintext |
| **ID Shield (Client)** | Hidden GPS/camera EXIF leaks location | Recipient downloads raw image file | Re-encoding through `<canvas>.toBlob('image/jpeg')` strips EXIF and GPS headers | Visible background details in the image remain user responsibility |
| **Encrypted Link Viewer** | Unauthorized link forwarding or replay | Recipient shares URL or reloads repeatedly | View-count limits, TTL expiry, and optional PBKDF2 password mode | Authorized recipient can take a screenshot or camera photo |
| **Link Creation API** | Bot spam / D1 storage exhaustion | Automated POST floods to link creation endpoint | Cloudflare Turnstile check, per-IP rate limiting, strict payload size cap (< 300 KB export) | Distributed residential botnets bypassing Turnstile |
| **`/api/unshorten`** | Server-Side Request Forgery (SSRF) | Attacker submits loopback, metadata (`169.254.169.254`), or private LAN URLs | Allow only `http`/`https`, block private/loopback IP ranges, cap redirects and timeouts | DNS rebinding between validation and fetch |
| **`/api/explain`** | PII leakage or prompt injection | User pastes Aadhaar/bank numbers or adversarial prompt text | Client-side PII scrubber (`scrub.js`) runs before API call; input length limits and fixed system instructions | Unstructured personal info missed by regex scrubber |
| **Scam Analyzer** | Rule evasion or false reassurance | Scammer uses homoglyphs, zero-width chars, or novel Hinglish wording | Unicode normalization, lookalike-domain checks, cautious verdict copy instead of "100% Safe" | Novel social-engineering scripts outside regex coverage |
| **Service Worker (`sw.js`)** | Cached sensitive API or viewer data | Browser caches decrypted pages or API JSON | Network-only bypass for `/api/*`, viewer, and manage routes; static shell caching only | Shared unlocked device retains tab memory until closed |

## Out of Scope
- Compromised user device (keyloggers, malicious browser extensions, OS malware).
- Out-of-band screenshots or photos captured by an authorized link recipient.