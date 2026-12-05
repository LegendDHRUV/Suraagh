import fs from 'node:fs';
import { analyze } from '../public/js/scam-rules.js';

const THRESHOLD = 50;
const args = new Set(process.argv.slice(2));
const useHoldout = args.has('--holdout');
const writeDocs = args.has('--write-docs');

function parseCSV(content) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    const next = content[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }

  const [header, ...data] = rows.filter((r) => r.length >= 4);
  const idx = {
    id: header.indexOf('id'),
    label: header.indexOf('label'),
    category: header.indexOf('category'),
    text: header.indexOf('text')
  };

  return data.map((cols) => ({
    id: cols[idx.id].trim(),
    label: cols[idx.label].trim(),
    category: cols[idx.category].trim(),
    text: cols[idx.text].trim()
  }));
}

function evaluate(filename) {
  const url = new URL(`../data/scam-dataset/${filename}`, import.meta.url);
  const records = parseCSV(fs.readFileSync(url, 'utf8'));

  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  const byCategory = {};
  const errors = [];

  for (const item of records) {
    const res = analyze(item.text);
    const predictedScam = res.score >= THRESHOLD;
    const actualScam = item.label === 'scam';

    if (!byCategory[item.category]) {
      byCategory[item.category] = { label: item.label, total: 0, correct: 0 };
    }
    byCategory[item.category].total++;

    if (actualScam && predictedScam) {
      tp++;
      byCategory[item.category].correct++;
    } else if (!actualScam && !predictedScam) {
      tn++;
      byCategory[item.category].correct++;
    } else if (!actualScam && predictedScam) {
      fp++;
      errors.push({ type: 'FP', id: item.id, category: item.category, score: res.score, text: item.text });
    } else {
      fn++;
      errors.push({ type: 'FN', id: item.id, category: item.category, score: res.score, text: item.text });
    }
  }

  const precision = tp + fp ? (tp / (tp + fp)) * 100 : 0;
  const recall = tp + fn ? (tp / (tp + fn)) * 100 : 0;
  const fpr = fp + tn ? (fp / (fp + tn)) * 100 : 0;
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;

  return { filename, total: records.length, tp, fp, fn, tn, precision, recall, fpr, f1, byCategory, errors };
}

function printReport(result, showErrors) {
  console.log(`\nDataset: ${result.filename} (${result.total} rows, threshold >= ${THRESHOLD})`);
  console.log(`TP: ${result.tp} | FP: ${result.fp} | FN: ${result.fn} | TN: ${result.tn}`);
  console.log(`Precision:        ${result.precision.toFixed(1)}%`);
  console.log(`Recall (Scams):   ${result.recall.toFixed(1)}%   [target >= 85.0%] ${result.recall >= 85 ? 'PASS' : 'FAIL'}`);
  console.log(`False-Alarm Rate: ${result.fpr.toFixed(1)}%   [target <  10.0%] ${result.fpr < 10 ? 'PASS' : 'FAIL'}`);
  console.log(`F1 Score:         ${result.f1.toFixed(1)}%\n`);

  console.table(
    Object.entries(result.byCategory).map(([category, stats]) => ({
      category,
      label: stats.label,
      total: stats.total,
      correct: stats.correct,
      accuracy: `${((stats.correct / stats.total) * 100).toFixed(1)}%`
    }))
  );

  if (showErrors && result.errors.length) {
    console.log('\nMisclassified dev rows:');
    for (const e of result.errors.slice(0, 20)) {
      console.log(`[${e.type}] #${e.id} (${e.category}, score=${e.score}): ${e.text.slice(0, 95)}`);
    }
  }
}

function buildMarkdown(dev, holdout) {
  const categoryRows = Object.entries(holdout.byCategory)
    .sort((a, b) => a[1].label.localeCompare(b[1].label) || a[0].localeCompare(b[0]))
    .map(([category, s]) => `| \`${category}\` | ${s.label} | ${s.total} | ${s.correct} | ${((s.correct / s.total) * 100).toFixed(1)}% |`)
    .join('\n');

  return `# Scam Rule Engine Benchmarks

## Dataset Overview
- **Total messages:** ${dev.total + holdout.total} (${dev.tp + dev.fn + holdout.tp + holdout.fn} scam, ${dev.tn + dev.fp + holdout.tn + holdout.fp} ham), scrubbed of personal identifiers.
- **Dev split:** ${dev.total} rows used for rule iteration and weight tuning.
- **Held-out test split:** ${holdout.total} rows (${holdout.tp + holdout.fn} scam, ${holdout.tn + holdout.fp} ham), untouched during rule tuning.
- **Classification cutoff:** \`score >= ${THRESHOLD}\` (suspicious / high risk).

## Results Summary

| Split | Rows | TP | FP | FN | TN | Precision | Recall | False-Alarm Rate | F1 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Dev | ${dev.total} | ${dev.tp} | ${dev.fp} | ${dev.fn} | ${dev.tn} | ${dev.precision.toFixed(1)}% | ${dev.recall.toFixed(1)}% | ${dev.fpr.toFixed(1)}% | ${dev.f1.toFixed(1)}% |
| **Held-Out** | **${holdout.total}** | **${holdout.tp}** | **${holdout.fp}** | **${holdout.fn}** | **${holdout.tn}** | **${holdout.precision.toFixed(1)}%** | **${holdout.recall.toFixed(1)}%** | **${holdout.fpr.toFixed(1)}%** | **${holdout.f1.toFixed(1)}%** |

- **Recall target (>= 85%):** ${holdout.recall >= 85 ? 'PASS' : 'FAIL'} (${holdout.recall.toFixed(1)}%)
- **False-alarm rate target (< 10%):** ${holdout.fpr < 10 ? 'PASS' : 'FAIL'} (${holdout.fpr.toFixed(1)}%)

## Per-Category Performance (Held-Out)

| Category | Label | Samples | Correct | Accuracy |
| :--- | :--- | :---: | :---: | :---: |
${categoryRows}

## Reproducing Locally
\`\`\`bash
node tests/benchmark.js
node tests/benchmark.js --holdout
\`\`\`

## Known Limitations
- Purely heuristic rules can miss novel social-engineering phrasing, Hinglish transliteration, or image-only scam screenshots.
- Short messages lacking URLs, payment demands, or impersonation markers score conservatively to keep false alarms low.
`;
}

if (writeDocs) {
  const dev = evaluate('dev.csv');
  const holdout = evaluate('holdout.csv');
  printReport(dev, false);
  printReport(holdout, false);
  const outUrl = new URL('../docs/benchmarks.md', import.meta.url);
  fs.writeFileSync(outUrl, buildMarkdown(dev, holdout), 'utf8');
  console.log('Updated docs/benchmarks.md');
} else {
  const result = evaluate(useHoldout ? 'holdout.csv' : 'dev.csv');
  printReport(result, !useHoldout);
}