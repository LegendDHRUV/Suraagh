# Suraagh

**Every trap leaves a trace.** Free scam-safety tools for India.

Live: https://app.suraagh.workers.dev

## What it does
- Check suspicious messages, links, QR codes and app files
- Ask a trusted person before you pay
- Mask ID copies and keep a record of who received them
- Golden Hour: deadline, drafts and evidence file after a loss
- Daily scam cases, passphrases and safety checks

## Built with
HTML, CSS and JavaScript (PWA), Cloudflare Workers, D1, Workers AI and Web Crypto.

## Run it
    npm install
    npx wrangler d1 migrations apply safekit-db --local
    npm run dev
    npm test

## Brochures
- [Brand pitch](docs/Suraagh_Brand_Pitch.pdf)
- [Technical overview](docs/Suraagh_Technical_Brochure.pdf)

## Limits
Suraagh can miss scams. Some features use a server. It is an information tool, not legal or financial advice. Lost money? Call 1930 and your bank immediately.

## Contact
hellosuraagh@gmail.com. To report a security problem, see SECURITY.md.
