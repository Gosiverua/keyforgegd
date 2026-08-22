/* ── ui.js — Interface Controller ─── */

'use strict';

// ── HELPERS ────────────────────────────────────
const $ = id => document.getElementById(id);
const $$ = sel => document.querySelectorAll(sel);

// Clipboard clears automatically this long after a copy, so a generated
// secret doesn't sit reachable to other apps/clipboard managers
// indefinitely. Disclosed to the user in the copy toast itself.
const CLIPBOARD_CLEAR_MS = 25000;
let clipboardClearTimer = null;

function isGenerationError(value) {
  return Object.values(PassGen.GENERATION_ERRORS).includes(value);
}

function flashOutput(id) {
  const el = $(id);
  if (!el) return;
  el.classList.remove('flash');
  void el.offsetWidth; // reflow
  el.classList.add('flash', 'generated');
}

function showCopyToast(msg = 'Copied!') {
  let toast = document.querySelector('.copy-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'copy-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toast._timeout);
  toast._timeout = setTimeout(() => toast.classList.remove('show'), 1800);
}

function scheduleClipboardClear() {
  clearTimeout(clipboardClearTimer);
  clipboardClearTimer = setTimeout(() => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText('').catch(() => {
        // Some browsers refuse clipboard writes once the tab has lost
        // focus — nothing sensitive is lost by failing silently here.
      });
    }
  }, CLIPBOARD_CLEAR_MS);
}

function copyText(text, btnId) {
  if (!text || isGenerationError(text)) return;
  navigator.clipboard.writeText(text).then(() => {
    showCopyToast(`Copied — clipboard clears in ${CLIPBOARD_CLEAR_MS / 1000}s`);
    scheduleClipboardClear();
    const btn = $(btnId);
    if (btn) {
      btn.classList.add('copied');
      btn.textContent = '✓';
      setTimeout(() => {
        btn.classList.remove('copied');
        btn.textContent = '⧉';
      }, 1500);
    }
  }).catch(() => {
    // Fallback for older browsers without the async Clipboard API
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity  = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    showCopyToast(`Copied — clipboard clears in ${CLIPBOARD_CLEAR_MS / 1000}s`);
    scheduleClipboardClear();
  });
}

// ── PANIC CLEAR ─────────────────────────────────
// Wipes every visible output, its DNA/strength UI, and the clipboard in one
// action. Nothing here was ever persisted anywhere, so this is instant and
// needs no confirmation step — a fresh value is one click away either way.
function panicClearAll() {
  clearTimeout(clipboardClearTimer);

  ['password', 'passphrase', 'pin', 'phonetic'].forEach(prefix => {
    const field = $(`${prefix}-output`);
    if (field) field.value = '';

    const dna = $(`dna-${prefix}`);
    if (dna) dna.replaceChildren();

    Entropy.updateStrengthUI(0, prefix);
    setGuardNote(prefix, false);
  });

  const guide = $('phonetic-guide');
  if (guide) guide.textContent = '';

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText('').catch(() => {});
  }

  showCopyToast('Cleared — outputs and clipboard wiped');
}

// ── GUARD-RELAXED NOTICE ────────────────────────
function setGuardNote(prefix, isRelaxed) {
  const note = $(`guard-note-${prefix}`);
  if (note) note.hidden = !isRelaxed;
}

// ── NETWORK STATUS ───────────────────────────────
// Purely a reflection of navigator.onLine — no network request is made to
// determine this. KeyForge functions identically either way; this just
// tells you honestly which state you're in.
function updateNetworkStatus() {
  const status = $('netStatus');
  const text   = $('netStatusText');
  if (!status || !text) return;

  const online = navigator.onLine;
  status.dataset.state = online ? 'online' : 'offline';
  text.textContent = online ? 'Online' : 'Offline';
}

function initNetworkStatus() {
  updateNetworkStatus();
  window.addEventListener('online', updateNetworkStatus);
  window.addEventListener('offline', updateNetworkStatus);
}

// ── SERVICE WORKER ───────────────────────────────
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then(reg => console.log('SW registered:', reg.scope))
      .catch(err => console.error('SW registration failed:', err));
  });
}

// ── TABS ───────────────────────────────────────
let activeTab = 'password';

function switchTab(tabId) {
  $$('.tab-btn').forEach(b => {
    const isActive = b.dataset.tab === tabId;
    b.classList.toggle('active', isActive);
    b.setAttribute('aria-selected', String(isActive));
  });
  $$('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `panel-${tabId}`));
  activeTab = tabId;
}

// ── COLLAPSIBLE SECTIONS ───────────────────────
function initCollapsibles() {
  $$('.collapsible-trigger').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.target;
      const body = $(targetId);
      if (!body) return;
      const isOpen = body.classList.contains('open');
      body.classList.toggle('open', !isOpen);
      btn.classList.toggle('open', !isOpen);
      // Rotate arrow
      const arrow = btn.querySelector('.collapse-arrow');
      if (arrow) arrow.style.transform = isOpen ? '' : 'rotate(180deg)';
    });
  });
}

// ── SEPARATOR CHIPS ────────────────────────────
function initSeparatorChips() {
  $$('.sep-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      $$('.sep-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
    });
  });
}

function getActiveSeparator() {
  const active = document.querySelector('.sep-chip.active');
  return active ? active.dataset.sep : '-';
}

// ── RANGE SLIDERS ──────────────────────────────
function initSliders() {
  $$('.slider').forEach(slider => {
    const valueId = slider.dataset.valueId;
    if (!valueId) return;
    const valueEl = $(valueId);
    if (valueEl) valueEl.textContent = slider.value;

    slider.addEventListener('input', () => {
      if (valueEl) valueEl.textContent = slider.value;
    });
  });
}


function readIntSetting(id, fallback) {
  const parsed = parseInt($(id)?.value, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function getPasswordOptions() {
  return {
    length:         readIntSetting('length', 16),
    useLower:       $('use-lower').checked,
    useUpper:       $('use-upper').checked,
    useDigits:      $('use-digits').checked,
    useSymbols:     $('use-symbols').checked,
    symbolSet:      ($('symbol-set').value || '!@#$%^&*()_+-=[]{}|;:,.<>?/~'),
    excludeAmbiguous: $('no-ambiguous').checked,
    noRepeating:    $('no-repeating').checked,
    noSequential:   $('no-sequential').checked,
    noWeakFragment: $('no-dict-frag').checked,
    customExclude:  $('custom-exclude').value || '',
    customInclude:  $('custom-include').value || '',
    minLower:       readIntSetting('min-lower', 1),
    minUpper:       readIntSetting('min-upper', 1),
    minDigits:      readIntSetting('min-digits', 1),
    minSymbols:     readIntSetting('min-symbols', 1),
  };
}

function getPassphraseOptions() {
  return {
    wordCount:  readIntSetting('word-count', 5),
    separator:  getActiveSeparator(),
    capitalize: $('phrase-capitalize').checked,
    appendNum:  $('phrase-numbers').checked,
    appendSym:  $('phrase-symbols').checked,
    useLeet:    $('phrase-leet').checked,
  };
}

function getPinOptions() {
  return {
    length:       readIntSetting('pin-length', 6),
    noRepeat:     $('pin-no-repeat').checked,
    noSequential: $('pin-no-seq').checked,
    noCommon:     $('pin-no-pattern').checked,
  };
}

function getPhoneticOptions() {
  const levelEl = document.querySelector('input[name="entropy-level"]:checked');
  return {
    syllableCount: readIntSetting('syllable-count', 3),
    entropyLevel:  levelEl ? levelEl.value : 'medium',
    capitalize:    $('phonetic-caps').checked,
  };
}


function renderPhoneticGuide(containerEl, guideString) {
  containerEl.textContent = '';
  if (!guideString) return;

  const wrapper = document.createElement('span');
  wrapper.className = 'phonetic-speak';
  wrapper.append('speak: ');

  const syllables = guideString.split(' · ');
  syllables.forEach((syl, i) => {
    const sylSpan = document.createElement('span');
    sylSpan.className = 'syllable';
    sylSpan.textContent = syl;
    wrapper.appendChild(sylSpan);

    if (i < syllables.length - 1) {
      const sepSpan = document.createElement('span');
      sepSpan.className = 'sep';
      sepSpan.textContent = ' · ';
      wrapper.appendChild(sepSpan);
    }
  });

  containerEl.appendChild(wrapper);
}

// ── GENERATE & UPDATE UI ───────────────────────
function generateAndDisplayPassword() {
  const opts   = getPasswordOptions();
  const result = PassGen.generatePassword(opts);
  const pwd    = result.password;

  $('password-output').value = pwd;
  flashOutput('password-output');
  setGuardNote('password', result.guardsRelaxed);

  if (isGenerationError(pwd)) {
    Entropy.updateStrengthUI(0, 'password');
    Entropy.renderEntropyDNA('', 'dna-password');
    return;
  }

  const pool = Entropy.getPoolSize(opts);
  const bits = Entropy.calcPasswordEntropy(opts.length, pool);
  Entropy.updateStrengthUI(bits, 'password');
  Entropy.renderEntropyDNA(pwd, 'dna-password');
}

function generateAndDisplayPassphrase() {
  const opts   = getPassphraseOptions();
  const phrase = PassGen.generatePassphrase(opts);
  const bits   = Entropy.calcPassphraseEntropy(
    opts.wordCount, PassGen.WORDLIST.length, opts.appendNum, opts.appendSym
  );

  $('passphrase-output').value = phrase;
  flashOutput('passphrase-output');
  Entropy.updateStrengthUI(bits, 'passphrase');
  Entropy.renderEntropyDNA(phrase, 'dna-passphrase');
}

function generateAndDisplayPin() {
  const opts   = getPinOptions();
  const result = PassGen.generatePin(opts);
  const pin    = result.pin;
  const bits   = Entropy.calcPinEntropy(opts.length);

  $('pin-output').value = pin;
  flashOutput('pin-output');
  setGuardNote('pin', result.guardsRelaxed);
  Entropy.updateStrengthUI(bits, 'pin');
}

function generateAndDisplayPhonetic() {
  const opts  = getPhoneticOptions();
  const result = PassGen.generatePhonetic(opts);
  const bits  = Entropy.calcPhoneticEntropy(opts.syllableCount, opts.entropyLevel);

  $('phonetic-output').value = result.password;
  flashOutput('phonetic-output');
  Entropy.updateStrengthUI(bits, 'phonetic');
  Entropy.renderEntropyDNA(result.password, 'dna-phonetic');

  const guide = $('phonetic-guide');
  const showGuide = $('phonetic-show-guide');
  if (guide) {
    if (!showGuide || showGuide.checked) {
      renderPhoneticGuide(guide, result.guide);
    } else {
      guide.textContent = '';
    }
  }
}

// ── LIVE REGENERATION ON SETTING CHANGE ────────
function attachSettingListeners() {
  // Regenerate on any password setting change
  const pwdTriggers = ['length','use-lower','use-upper','use-digits','use-symbols',
                       'no-ambiguous','no-repeating','no-sequential','no-dict-frag',
                       'min-lower','min-upper','min-digits','min-symbols',
                       'symbol-set','custom-exclude','custom-include'];
  pwdTriggers.forEach(id => {
    const el = $(id);
    if (el) el.addEventListener('change', generateAndDisplayPassword);
    if (el && el.type === 'range') el.addEventListener('input', generateAndDisplayPassword);
  });

  // Passphrase settings
  ['word-count','phrase-capitalize','phrase-numbers','phrase-symbols','phrase-leet'].forEach(id => {
    const el = $(id);
    if (el) el.addEventListener('change', generateAndDisplayPassphrase);
    if (el && el.type === 'range') el.addEventListener('input', generateAndDisplayPassphrase);
  });

  // Separator chips
  $$('.sep-chip').forEach(chip => {
    chip.addEventListener('click', generateAndDisplayPassphrase);
  });

  // PIN settings
  ['pin-length','pin-no-repeat','pin-no-seq','pin-no-pattern'].forEach(id => {
    const el = $(id);
    if (el) el.addEventListener('change', generateAndDisplayPin);
    if (el && el.type === 'range') el.addEventListener('input', generateAndDisplayPin);
  });

  // Phonetic settings
  ['syllable-count','phonetic-caps','phonetic-show-guide'].forEach(id => {
    const el = $(id);
    if (el) el.addEventListener('change', generateAndDisplayPhonetic);
    if (el && el.type === 'range') el.addEventListener('input', generateAndDisplayPhonetic);
  });

  $$('input[name="entropy-level"]').forEach(r => {
    r.addEventListener('change', generateAndDisplayPhonetic);
  });
}

// ── KEYBOARD SHORTCUT ──────────────────────────
document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
    e.preventDefault();
    switch (activeTab) {
      case 'password':   generateAndDisplayPassword();   break;
      case 'passphrase': generateAndDisplayPassphrase(); break;
      case 'pin':        generateAndDisplayPin();        break;
      case 'phonetic':   generateAndDisplayPhonetic();   break;
    }
  }
});

// ── INIT ───────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initCollapsibles();
  initSeparatorChips();
  initSliders();
  attachSettingListeners();
  initNetworkStatus();
  registerServiceWorker();

  // Tab buttons
  $$('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Panic clear
  $('panicClear')?.addEventListener('click', panicClearAll);

  // Generate buttons
  $('gen-password')  ?.addEventListener('click', generateAndDisplayPassword);
  $('gen-passphrase')?.addEventListener('click', generateAndDisplayPassphrase);
  $('gen-pin')       ?.addEventListener('click', generateAndDisplayPin);
  $('gen-phonetic')  ?.addEventListener('click', generateAndDisplayPhonetic);

  // Refresh icons
  $('refresh-password')  ?.addEventListener('click', generateAndDisplayPassword);
  $('refresh-passphrase')?.addEventListener('click', generateAndDisplayPassphrase);
  $('refresh-pin')       ?.addEventListener('click', generateAndDisplayPin);
  $('refresh-phonetic')  ?.addEventListener('click', generateAndDisplayPhonetic);

  // Copy icons
  $('copy-password')  ?.addEventListener('click', () =>
    copyText($('password-output').value, 'copy-password'));
  $('copy-passphrase')?.addEventListener('click', () =>
    copyText($('passphrase-output').value, 'copy-passphrase'));
  $('copy-pin')       ?.addEventListener('click', () =>
    copyText($('pin-output').value, 'copy-pin'));
  $('copy-phonetic')  ?.addEventListener('click', () =>
    copyText($('phonetic-output').value, 'copy-phonetic'));

  // Click output field = copy
  $$('.output-field').forEach(f => {
    f.addEventListener('click', () => {
      if (f.value && !isGenerationError(f.value)) {
        const copyBtnId = 'copy-' + f.id.replace('-output','');
        copyText(f.value, copyBtnId);
      }
    });
  });

  // DNA legend
  Entropy.renderDNALegend('dna-legend-password');

  // Initial generation
  generateAndDisplayPassword();
  generateAndDisplayPassphrase();
  generateAndDisplayPin();
  generateAndDisplayPhonetic();

  // Preloader
  const preloader = $('preloader');
  if (preloader) {
    preloader.classList.add('fade-out');
    setTimeout(() => preloader.style.display = 'none', 600);
  }
});
