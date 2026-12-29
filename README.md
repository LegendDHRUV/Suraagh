# Suraagh
Free scam-safety tools for India: check a message, ask someone before paying, act fast after a loss.

## Layout
public/ site and browser code; src/ Cloudflare Worker routes; migrations/ D1; mailer.gs email script.

## Run
    npm install
    npx wrangler d1 migrations apply safekit-db --local
    npm run dev
    npm test

## Secrets
ADMIN_KEY, SALT, MAIL_KEY, TURNSTILE_SECRET (set with: npx wrangler secret put NAME)

## Deploy
    npm run deploy
