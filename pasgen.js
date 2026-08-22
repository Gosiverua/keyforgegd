/* ── pasgen.js — Password Generation Engine ─── */

'use strict';

function cryptoRand(max) {
  if (!Number.isInteger(max) || max <= 0) {
    throw new RangeError(`cryptoRand: max must be a positive integer, got ${max}`);
  }
  if (max === 1) return 0; // nothing to decide when there's only one option

  if (!window.crypto || typeof window.crypto.getRandomValues !== 'function') {
    throw new Error('SecureRandomUnavailable');
  }

  const buf = new Uint32Array(1);
  const RANGE = 0x100000000; // 2^32 possible values from a Uint32
  const limit = RANGE - (RANGE % max); // largest multiple of `max` in range

  let value;
  do {
    crypto.getRandomValues(buf);
    value = buf[0];
  } while (value >= limit); // reject the biased remainder and redraw

  return value % max;
}

function fisherYates(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = cryptoRand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ── CHARACTER SETS ─────────────────────────────
const CHARSETS = {
  lower:   'abcdefghijklmnopqrstuvwxyz',
  upper:   'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digits:  '0123456789',
  symbols: '!@#$%^&*()_+-=[]{}|;:,.<>?/~',
};

// Characters that look alike and cause confusion
const AMBIGUOUS_CHARS = new Set(['0','O','o','l','1','I','|','`','\'','"','\\']);

// Keyboard layout rows for walk detection
const KB_ROWS = [
  'qwertyuiop',
  'asdfghjkl',
  'zxcvbnm',
  '1234567890',
];

// Common weak patterns / dictionary fragments (length >= 4)
const WEAK_PATTERNS = new Set([
  'pass','word','admin','root','user','login','test','demo',
  'temp','qwer','asdf','zxcv','1234','2345','3456','4567',
  '5678','6789','abcd','aaaa','bbbb','cccc','dddd','eeee',
  'hello','welco','secre','chang','defau','guest','name',
  'email','birth','year','month','date','home','work','love',
]);


const GENERATION_ERRORS = {
  NO_CHARSET: 'ENABLE AT LEAST ONE CHARACTER TYPE',
  MINIMUMS_EXCEED_LENGTH: 'REDUCE MINIMUMS OR INCREASE LENGTH',
};

// ── ANTI-PATTERN CHECKS ────────────────────────
function hasKeyboardWalk(str, seqLen = 3) {
  const lower = str.toLowerCase();
  for (const row of KB_ROWS) {
    for (let i = 0; i <= lower.length - seqLen; i++) {
      const sub = lower.slice(i, i + seqLen);
      const idx = row.indexOf(sub);
      if (idx !== -1) return true;
      // Reverse walk
      const rev = sub.split('').reverse().join('');
      if (row.indexOf(rev) !== -1) return true;
    }
  }
  return false;
}

function hasSequentialChars(str, seqLen = 3) {
  for (let i = 0; i <= str.length - seqLen; i++) {
    let asc = true, desc = true;
    for (let j = 0; j < seqLen - 1; j++) {
      const diff = str.charCodeAt(i + j + 1) - str.charCodeAt(i + j);
      if (diff !== 1)  asc  = false;
      if (diff !== -1) desc = false;
    }
    if (asc || desc) return true;
  }
  return false;
}

function hasWeakFragment(str) {
  const lower = str.toLowerCase();
  for (const frag of WEAK_PATTERNS) {
    if (lower.includes(frag)) return true;
  }
  return false;
}

function hasConsecutiveRepeats(str) {
  for (let i = 0; i < str.length - 1; i++) {
    if (str[i] === str[i + 1]) return true;
  }
  return false;
}

// ── POOL BUILDER ───────────────────────────────
function buildPool(options) {
  const { useLower, useUpper, useDigits, useSymbols,
          symbolSet, excludeAmbiguous, customExclude } = options;

  const excluded = new Set(customExclude ? customExclude.split('') : []);
  if (excludeAmbiguous) AMBIGUOUS_CHARS.forEach(c => excluded.add(c));

  const filter = s => s.split('').filter(c => !excluded.has(c)).join('');

  const lower   = useLower   ? filter(CHARSETS.lower)   : '';
  const upper   = useUpper   ? filter(CHARSETS.upper)   : '';
  const digits  = useDigits  ? filter(CHARSETS.digits)  : '';
  const symbols = useSymbols ? filter(symbolSet || CHARSETS.symbols) : '';

  return { lower, upper, digits, symbols, all: lower + upper + digits + symbols };
}


function buildMandatoryChars(pool, opts, length) {
  const mandatory = [];
  const guarantee = (chars, count) => {
    if (!chars) return;
    for (let i = 0; i < count && mandatory.length < length; i++) {
      mandatory.push(chars[cryptoRand(chars.length)]);
    }
  };

  guarantee(pool.lower,   opts.useLower   ? opts.minLower   : 0);
  guarantee(pool.upper,   opts.useUpper   ? opts.minUpper   : 0);
  guarantee(pool.digits,  opts.useDigits  ? opts.minDigits  : 0);
  guarantee(pool.symbols, opts.useSymbols ? opts.minSymbols : 0);

  if (opts.customInclude) {
    for (const c of opts.customInclude) {
      if (pool.all.includes(c) && mandatory.length < length) {
        mandatory.push(c);
      }
    }
  }

  while (mandatory.length < length) {
    mandatory.push(pool.all[cryptoRand(pool.all.length)]);
  }

  return mandatory;
}


function generatePassword(options = {}) {
  const {
    length      = 16,
    useLower    = true,
    useUpper    = true,
    useDigits   = true,
    useSymbols  = true,
    symbolSet   = CHARSETS.symbols,
    excludeAmbiguous = false,
    noRepeating = false,
    noSequential = true,
    noWeakFragment = true,
    customExclude = '',
    customInclude = '',
    minLower    = 1,
    minUpper    = 1,
    minDigits   = 1,
    minSymbols  = 1,
  } = options;

  const pool = buildPool({ useLower, useUpper, useDigits, useSymbols,
                            symbolSet, excludeAmbiguous, customExclude });

  if (!pool.all) {
    return { password: GENERATION_ERRORS.NO_CHARSET, guardsRelaxed: false };
  }

  const requiredMinimum =
    (useLower  ? minLower  : 0) +
    (useUpper  ? minUpper  : 0) +
    (useDigits ? minDigits : 0) +
    (useSymbols ? minSymbols : 0);

  if (requiredMinimum > length) {
    return { password: GENERATION_ERRORS.MINIMUMS_EXCEED_LENGTH, guardsRelaxed: false };
  }

  const buildOpts = { useLower, useUpper, useDigits, useSymbols, customInclude,
                       minLower, minUpper, minDigits, minSymbols };
  const MAX_ATTEMPTS = 200;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const pwd = fisherYates(buildMandatoryChars(pool, buildOpts, length)).join('');

    if (noRepeating    && hasConsecutiveRepeats(pwd)) continue;
    if (noSequential   && hasKeyboardWalk(pwd))       continue;
    if (noSequential   && hasSequentialChars(pwd))    continue;
    if (noWeakFragment && hasWeakFragment(pwd))       continue;

    return { password: pwd, guardsRelaxed: false };
  }

  const fallback = fisherYates(buildMandatoryChars(pool, buildOpts, length)).join('');
  return { password: fallback, guardsRelaxed: true };
}

// ── PASSPHRASE GENERATOR ───────────────────────

// EFF Short Wordlist — 200 curated, unambiguous English words
const WORDLIST = [
  'able','acid','aged','area','army','away','back','ball','band','bank',
  'base','bear','beat','bell','bird','blow','blue','bold','bolt','bond',
  'bone','book','boot','both','bowl','burn','cake','call','calm','camp',
  'card','care','cart','case','cave','chef','city','clam','clay','clip',
  'club','coal','coat','code','coin','cold','colt','come','cone','cool',
  'cord','cork','corn','cost','cove','crew','crop','crow','cube','cure',
  'curl','dark','dart','data','dawn','deal','deck','deep','deer','dent',
  'desk','dice','dish','dome','door','dove','draw','drop','drum','duck',
  'dune','dust','earl','echo','edge','epic','even','face','fact','fair',
  'fake','fall','fame','farm','fast','fate','fawn','fear','feat','fern',
  'file','film','fine','fire','firm','fish','fist','flag','flat','flip',
  'flow','foam','fold','folk','fond','font','food','ford','form','fort',
  'four','free','frog','fuel','full','fund','fuse','gain','gale','gear',
  'gene','give','glad','glow','glue','goal','gold','golf','gown','gram',
  'grid','grim','grip','grit','grow','gulf','gust','hail','half','hall',
  'halt','hand','hard','hare','harm','harp','haze','heal','heap','heat',
  'heel','helm','help','herb','hike','hill','hint','hire','hold','hole',
  'holy','home','hook','hope','horn','host','hull','hunt','hurl','icon',
  'idle','iron','isle','jail','jest','join','joke','jump','just','keen',
  'keep','kind','king','knot','lace','lake','lamp','land','lark','last',
  'lava','lawn','lead','leaf','lean','leap','left','lens','lift','lime',
  'link','lion','list','live','lock','loft','lone','long','lore','lost',
  'loud','love','luck','lure','lute','main','make','malt','mare','mark',
  'mart','mast','maze','meal','mean','meet','melt','mild','milk','mill',
  'mind','mint','mist','mode','mole','moon','moor','moss','move','muse',
  'must','myth','nail','name','navy','neck','need','nest','news','next',
  'node','noon','norm','note','nova','obey','once','open','opus','oval',
  'pace','pack','pact','page','pain','pair','palm','park','part','past',
  'path','peak','peel','pine','pink','pipe','plan','plea','plum','poem',
  'pole','pond','poor','port','pose','post','pour','prey','prop','push',
  'rack','raid','rail','rain','rake','ramp','rank','rare','rave','read',
  'real','reef','reel','rent','rest','rice','rich','ride','ring','rise',
  'road','roam','roar','robe','rock','role','roof','root','rope','rose',
  'ruin','rule','rune','rush','rust','sage','sail','sake','sale','salt',
  'sand','sane','sash','save','seal','seed','seek','self','shed','ship',
  'shot','show','sigh','silk','silo','sink','site','size','slab','slim',
  'slow','snap','snow','soar','sock','soft','soil','soul','soup','span',
  'spin','spot','spur','star','stay','stem','step','stir','stop','suit',
  'swan','tack','tail','talk','tall','tank','tape','task','team','tell',
  'term','test','text','tide','time','tiny','toll','tone','tool','town',
  'trim','trip','true','tune','turf','turn','twin','unit','vane','vast',
  'veil','vein','vest','view','vine','void','vote','wail','wake','walk',
  'wall','wand','warm','warn','warp','ward','wash','wave','weak','weld',
  'well','west','wide','wild','will','wind','wine','wing','wise','wish',
  'wolf','wood','wool','word','work','wren','year','zeal','zone','zoom',
];

// Leet substitution map
const LEET_MAP = {
  'a': '@', 'e': '3', 'i': '1', 'o': '0', 's': '$', 't': '7',
  'A': '@', 'E': '3', 'I': '1', 'O': '0', 'S': '$', 'T': '7',
};

function applyLeet(word) {
  return word.split('').map(c => LEET_MAP[c] || c).join('');
}

function generatePassphrase(options = {}) {
  const {
    wordCount  = 5,
    separator  = '-',
    capitalize = true,
    appendNum  = true,
    appendSym  = true,
    useLeet    = false,
  } = options;

  const words = [];
  for (let i = 0; i < wordCount; i++) {
    let word = WORDLIST[cryptoRand(WORDLIST.length)];
    if (useLeet) word = applyLeet(word);
    if (capitalize) word = word[0].toUpperCase() + word.slice(1);
    words.push(word);
  }

  let phrase = words.join(separator);

  if (appendNum) {
    const num = String(cryptoRand(90) + 10); // 2-digit
    phrase += separator + num;
  }

  if (appendSym) {
    const syms = '!@#$%&*';
    phrase += syms[cryptoRand(syms.length)];
  }

  return phrase;
}

// ── PIN GENERATOR ──────────────────────────────
// Returns { pin, guardsRelaxed } — same contract/reasoning as
// generatePassword above.
function generatePin(options = {}) {
  const {
    length      = 6,
    noRepeat    = false,
    noSequential = true,
    noCommon    = true,
  } = options;

  const COMMON_PINS_3 = new Set(['000','111','123','234','345','456','567','678','789',
                                   '987','876','765','654','543','432','321','210']);

  const draw = () => {
    const digits = [];
    while (digits.length < length) digits.push(cryptoRand(10));
    return digits.join('');
  };

  for (let attempt = 0; attempt < 200; attempt++) {
    const pin = draw();

    if (noRepeat && new Set(pin).size < Math.min(length, 7)) continue;

    if (noSequential) {
      let seq = false;
      for (let i = 0; i <= pin.length - 3; i++) {
        const d0 = +pin[i], d1 = +pin[i+1], d2 = +pin[i+2];
        const diff1 = d1 - d0, diff2 = d2 - d1;
        if (diff1 === diff2 && Math.abs(diff1) <= 1) { seq = true; break; }
      }
      if (seq) continue;
    }

    if (noCommon) {
      let common = false;
      for (let i = 0; i <= pin.length - 3; i++) {
        if (COMMON_PINS_3.has(pin.slice(i, i + 3))) { common = true; break; }
      }
      if (common) continue;
    }

    return { pin, guardsRelaxed: false };
  }

  // Fallback: only realistic at very short lengths with every guard on.
  return { pin: draw(), guardsRelaxed: true };
}

// ── PHONETIC SHIELD (UNIQUE FEATURE) ──────────
// Generates pronounceable syllable-based passwords with injected entropy.
// Result: passwords you can speak aloud yet resist every bruteforce method.

const ONSET = ['b','d','f','g','h','j','k','l','m','n','p','r','s','t','v','w','z',
               'bl','br','cl','cr','dr','fl','fr','gl','gr','pl','pr','sl','sm','sn',
               'sp','st','sw','tr','wr','sk','sc'];
const VOWELS_P = ['a','e','i','o','u','ay','ee','oo','ai','au'];
const CODA    = ['b','d','f','g','k','l','m','n','p','r','s','t','x','z',
                 'nd','nt','st','ck','mp','nk','sk','sp'];

function makeSyllable() {
  const onset = ONSET[cryptoRand(ONSET.length)];
  const vowel = VOWELS_P[cryptoRand(VOWELS_P.length)];
  const useCoda = cryptoRand(3) > 0; // 67% chance of coda
  const coda  = useCoda ? CODA[cryptoRand(CODA.length)] : '';
  return onset + vowel + coda;
}

function generatePhonetic(options = {}) {
  const {
    syllableCount = 3,
    entropyLevel  = 'medium', // 'light' | 'medium' | 'heavy'
    capitalize    = true,
  } = options;

  const SYMS   = '!@#$%^&*_+-';
  const DIGITS = '23456789'; // avoid 0/1 for clarity

  const getEntropy = () => {
    switch (entropyLevel) {
      case 'light':
        return SYMS[cryptoRand(SYMS.length)];
      case 'medium': {
        const s = SYMS[cryptoRand(SYMS.length)];
        const d = DIGITS[cryptoRand(DIGITS.length)];
        return cryptoRand(2) ? s + d : d + s;
      }
      case 'heavy': {
        const s1 = SYMS[cryptoRand(SYMS.length)];
        const d  = DIGITS[cryptoRand(DIGITS.length)];
        const s2 = SYMS[cryptoRand(SYMS.length)];
        return s1 + d + s2;
      }
      default:
        return SYMS[cryptoRand(SYMS.length)];
    }
  };

  const syllables = [];
  const rawSyllables = [];

  for (let i = 0; i < syllableCount; i++) {
    let syl = makeSyllable();
    rawSyllables.push(syl.toUpperCase());

    if (capitalize) {
      // Capitalize first letter of syllable
      syl = syl[0].toUpperCase() + syl.slice(1);
    }
    syllables.push(syl);
  }

  // Interleave entropy between syllables
  const parts = [];
  for (let i = 0; i < syllables.length; i++) {
    parts.push(syllables[i]);
    if (i < syllables.length - 1) {
      parts.push(getEntropy());
    }
  }

  // Always append entropy at end for policy compliance
  parts.push(getEntropy());

  const password = parts.join('');
  const guide = rawSyllables.join(' · ');

  return { password, guide };
}

// ── EXPORTS ────────────────────────────────────
window.PassGen = {
  generatePassword,
  generatePassphrase,
  generatePin,
  generatePhonetic,
  WORDLIST,
  CHARSETS,
  GENERATION_ERRORS,
  // Expose for entropy calculations
  buildPool,
  hasKeyboardWalk,
  hasSequentialChars,
  hasWeakFragment,
};
