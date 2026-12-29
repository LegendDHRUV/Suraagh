# Scam Rule Engine Benchmarks

## Dataset Overview
- **Total messages:** 210 (105 scam, 105 ham), scrubbed of personal identifiers.
- **Dev split:** 170 rows used for rule iteration and weight tuning.
- **Held-out test split:** 40 rows (20 scam, 20 ham), untouched during rule tuning.
- **Classification cutoff:** `score >= 50` (suspicious / high risk).

## Results Summary

| Split | Rows | TP | FP | FN | TN | Precision | Recall | False-Alarm Rate | F1 | | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Dev | 170 | 84 | 1 | 1 | 84 | 98.8% | 98.8% | 1.2% | 98.8% |
| **Held-Out** | **40** | **12** | **0** | **8** | **20** | **100.0%** | **60.0%** | **0.0%** | **75.0%** |

- **Recall target (>= 85%):** FAIL (60.0%)
- **False-alarm rate target (< 10%):** PASS (0.0%)

## Per-Category Performance (Held-Out)

| Category | Label | Samples | Correct | Accuracy |
| :--- | :--- | :---: | :---: | :---: |
| `bank_alert` | ham | 4 | 4 | 100.0% |
| `delivery_alert` | ham | 7 | 7 | 100.0% |
| `otp_sms` | ham | 4 | 4 | 100.0% |
| `real_hr` | ham | 5 | 5 | 100.0% |
| `digital_arrest` | scam | 5 | 3 | 60.0% |
| `fake_internship` | scam | 2 | 2 | 100.0% |
| `kyc_block` | scam | 5 | 2 | 40.0% |
| `lottery_prize` | scam | 2 | 0 | 0.0% |
| `telegram_task` | scam | 3 | 3 | 100.0% |
| `upi_collect` | scam | 3 | 2 | 66.7% |

## Reproducing Locally
```bash
node tests/benchmark.js
node tests/benchmark.js --holdout
```

## Known Limitations
- Purely heuristic rules can miss novel social-engineering phrasing, Hinglish transliteration, or image-only scam screenshots.
- Short messages lacking URLs, payment demands, or impersonation markers score conservatively to keep false alarms low.
