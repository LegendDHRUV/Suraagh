import fs from 'node:fs';

const MASTER = new URL('../data/scam-dataset/labeled.csv', import.meta.url);
const DEV = new URL('../data/scam-dataset/dev.csv', import.meta.url);
const HOLDOUT = new URL('../data/scam-dataset/holdout.csv', import.meta.url);

function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, seed) {
  const rand = mulberry32(seed);
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const raw = fs.readFileSync(MASTER, 'utf8').trim();
const [header, ...lines] = raw.split(/\r?\n/);

const scams = lines.filter((line) => line.split(',')[1] === 'scam');
const hams = lines.filter((line) => line.split(',')[1] === 'ham');

const shuffledScams = shuffle(scams, 20261205);
const shuffledHams = shuffle(hams, 20261206);

const holdout = [...shuffledScams.slice(0, 20), ...shuffledHams.slice(0, 20)]; const dev = [...shuffledScams.slice(20), ...shuffledHams.slice(20)];

fs.writeFileSync(DEV, `${header}\n${dev.join('\n')}\n`, 'utf8'); fs.writeFileSync(HOLDOUT, `${header}\n${holdout.join('\n')}\n`, 'utf8');

console.log(`Split complete -> dev: ${dev.length} rows, holdout: ${holdout.length} rows`);
