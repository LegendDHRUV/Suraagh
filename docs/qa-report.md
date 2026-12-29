# Real-Device QA Report

- **Live URL:** [paste your workers.dev URL]
- **Date:** 2026-12-05
- **Android Phone:** [Phone model + Chrome]
- **iOS Phone:** [iPhone model + Safari]

## Phone Checks

| # | Test | Android Chrome | iOS Safari |
| :---: | :--- | :---: | :---: |
| 1 | WhatsApp Preview (1-view link stays at 1 view left after preview loads) | [PASS/FAIL] | [PASS/FAIL] |
| 2 | Single-View Burn (opens once on 2nd phone, reload shows expired) | [PASS/FAIL] | [PASS/FAIL] |
| 3 | Airplane Mode (`/shield.html` redacts and downloads with internet OFF) | [PASS/FAIL] | [PASS/FAIL] |

## Lighthouse Mobile Audit (Chrome Incognito)

| Page | Performance (>= 90) | Accessibility (>= 90) | Console CSP Errors |
| :--- | :---: | :---: | :---: |
| `/` | [score] | [score] | 0 |
| `/shield.html` | [score] | [score] | 0 |
| `/scam.html` | [score] | [score] | 0 |
