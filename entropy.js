/* ── entropy.js — Entropy Engine & DNA Renderer ── */

'use strict';

// ── POOL SIZE CALCULATOR ───────────────────────
function getPoolSize(options = {}) {
  const {
    useLower   = true,
    useUpper   = true,
    useDigits  = true,
    useSymbols = true,
    symbolSet  = '!@#$%^&*()_+-=[]{}|;:,.<>?/~',
    excludeAmbiguous = false,
    customExclude    = '',
  } = options;

  const excluded = new Set(customExclude ? customExclude.split('') : []);
  if (excludeAmbiguous) {
    ['0','O','o','l','1','I','|','`','\'','"','\\'].forEach(c => excluded.add(c));
  }

  let pool = 0;
  if (useLower)   pool += 'abcdefghijklmnopqrstuvwxyz'.split('').filter(c => !excluded.has(c)).length;
  if (useUpper)   pool += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').filter(c => !excluded.has(c)).length;
  if (useDigits)  pool += '0123456789'.split('').filter(c => !excluded.has(c)).length;
  if (useSymbols) pool += symbolSet.split('').filter(c => !excluded.has(c)).length;

  return Math.max(2, pool);
}

// ── ENTROPY CALCULATION ────────────────────────
function calcPasswordEntropy(length, poolSize) {
  if (length <= 0 || poolSize <= 1) return 0;
  return length * Math.log2(poolSize);
}

function calcPassphraseEntropy(wordCount, wordListSize = 200, hasNum = true, hasSym = true) {
  let entropy = wordCount * Math.log2(wordListSize);
  if (hasNum) entropy += Math.log2(90);   // 2-digit number
  if (hasSym) entropy += Math.log2(7);    // symbol from pool of 7
  return entropy;
}

function calcPinEntropy(length) {
  return length * Math.log2(10);
}

function calcPhoneticEntropy(syllableCount, entropyLevel) {
  // Syllable space: ~39 onsets × 10 vowels × 17 codas ≈ 6630 + no-coda variants
  const sylSpace = 39 * 10 * 17 + 39 * 10; // rough count
  let entropy = syllableCount * Math.log2(sylSpace);
  // Injected entropy chars
  const injectedChars = { light: 1, medium: 2, heavy: 3 }[entropyLevel] || 2;
  const injections    = syllableCount - 1 + 1; // between + end
  const symPool = 11; // SYMS length
  const digPool = 8;
  entropy += injections * injectedChars * Math.log2(symPool + digPool);
  return entropy;
}

// ── CRACK TIME ESTIMATION ──────────────────────
// Assumes offline attack: 1 trillion guesses/sec (modern GPU farm, raw MD5/SHA)
// For bcrypt/argon2 the real times are orders of magnitude longer.
function getCrackTime(entropyBits) {
  const GPS  = 1e12; // guesses per second
  // Average-case: half the keyspace
  const secs = Math.pow(2, entropyBits - 1) / GPS;

  if (secs < 0.001)           return '< 1 ms';
  if (secs < 1)               return `${(secs * 1000).toFixed(0)} ms`;
  if (secs < 60)              return `${secs.toFixed(1)} sec`;
  if (secs < 3600)            return `${(secs / 60).toFixed(1)} min`;
  if (secs < 86400)           return `${(secs / 3600).toFixed(1)} hrs`;
  if (secs < 2592000)         return `${(secs / 86400).toFixed(1)} days`;
  if (secs < 31536000)        return `${(secs / 2592000).toFixed(1)} months`;
  const yrs = secs / 31536000;
  if (yrs < 1000)             return `${yrs.toFixed(0)} years`;
  if (yrs < 1e6)              return `${(yrs/1e3).toFixed(1)}K years`;
  if (yrs < 1e9)              return `${(yrs/1e6).toFixed(1)}M years`;
  if (yrs < 1e12)             return `${(yrs/1e9).toFixed(1)}B years`;
  if (yrs < 1e15)             return `${(yrs/1e12).toFixed(1)}T years`;
  return '∞ (heat death of universe)';
}

// ── STRENGTH LEVELS ────────────────────────────
const STRENGTH_LEVELS = [
  { min: 0,   max: 35,  label: 'Very Weak',     css: 'var(--s0)', pct: 10  },
  { min: 36,  max: 55,  label: 'Weak',          css: 'var(--s1)', pct: 28  },
  { min: 56,  max: 72,  label: 'Fair',          css: 'var(--s2)', pct: 50  },
  { min: 73,  max: 94,  label: 'Strong',        css: 'var(--s3)', pct: 72  },
  { min: 95,  max: 127, label: 'Very Strong',   css: 'var(--s4)', pct: 88  },
  { min: 128, max: Infinity, label: 'Fortress', css: 'var(--s5)', pct: 100 },
];

function getStrengthLevel(entropyBits) {
  return STRENGTH_LEVELS.find(l => entropyBits >= l.min && entropyBits < l.max)
    || STRENGTH_LEVELS[0];
}

// ── UPDATE STRENGTH METER ──────────────────────
function updateStrengthUI(entropy, prefix) {
  const level    = getStrengthLevel(entropy);
  const crack    = getCrackTime(entropy);

  const labelEl  = document.getElementById(`strength-label-${prefix}`);
  const bitsEl   = document.getElementById(`entropy-bits-${prefix}`);
  const crackEl  = document.getElementById(`crack-time-${prefix}`);
  const fillEl   = document.getElementById(`strength-fill-${prefix}`);

  if (labelEl) {
    labelEl.textContent = level.label;
    labelEl.style.setProperty('--level-color', level.css);
  }
  if (bitsEl)  bitsEl.textContent  = `${Math.round(entropy)} bits`;
  if (crackEl) crackEl.textContent = `~${crack}`;
  if (fillEl) {
    fillEl.style.setProperty('--level-color', level.css);
    fillEl.style.width = level.pct + '%';
  }
}

// ── ENTROPY DNA RENDERER ───────────────────────
// Renders a colored bar where each character is a cell colored by its class.
// Upper = coral, Lower = silver, Digit = cyan, Symbol = gold
const DNA_COLORS = {
  upper:  'var(--dna-upper)',
  lower:  'var(--dna-lower)',
  digit:  'var(--dna-digit)',
  symbol: 'var(--dna-symbol)',
};

function charCategory(c) {
  if (/[A-Z]/.test(c)) return 'upper';
  if (/[a-z]/.test(c)) return 'lower';
  if (/[0-9]/.test(c)) return 'digit';
  return 'symbol';
}

function renderEntropyDNA(password, containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.replaceChildren();

  if (!password || password.length < 2) return;

  for (let i = 0; i < password.length; i++) {
    const c    = password[i];
    const cat  = charCategory(c);
    const cell = document.createElement('span');
    cell.className = 'dna-cell';
    cell.style.setProperty('--cell-color', DNA_COLORS[cat]);
    cell.setAttribute('title', `"${c}" — ${cat}`);    
    const h = 8 + Math.floor(Math.random() * 6);
    cell.style.height = h + 'px';
    container.appendChild(cell);
  }
}

// ── DNA LEGEND ─────────────────────────────────
function renderDNALegend(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const items = [
    { label: 'Uppercase', color: 'var(--dna-upper)' },
    { label: 'Lowercase', color: 'var(--dna-lower)' },
    { label: 'Digit',     color: 'var(--dna-digit)'  },
    { label: 'Symbol',    color: 'var(--dna-symbol)' },
  ];

  container.replaceChildren();

  items.forEach(({ label, color }) => {
    const item = document.createElement('span');
    item.className = 'dna-legend-item';

    const dot = document.createElement('span');
    dot.className = 'dna-legend-dot';
    dot.style.background = color;

    const text = document.createElement('span');
    text.textContent = label;

    item.append(dot, text);
    container.appendChild(item);
  });
}

// ── EXPORTS ────────────────────────────────────
window.Entropy = {
  getPoolSize,
  calcPasswordEntropy,
  calcPassphraseEntropy,
  calcPinEntropy,
  calcPhoneticEntropy,
  getCrackTime,
  getStrengthLevel,
  updateStrengthUI,
  renderEntropyDNA,
  renderDNALegend,
};
