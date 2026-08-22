
'use strict';

const THEME_STORAGE_KEY = 'kf-theme';

function getStoredTheme() {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY);
  } catch (err) {
    // localStorage throws in some private-browsing / storage-disabled
    // configurations. Falling back to system preference keeps the app
    // usable instead of crashing on a blocked API.
    console.warn('Theme: localStorage unavailable, using system preference.', err);
    return null;
  }
}

function storeTheme(theme) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch (err) {
    console.warn('Theme: could not persist preference for next visit.', err);
  }
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const btn = document.getElementById('themeToggle');
  if (btn) btn.textContent = theme === 'dark' ? '☀' : '⏾';
  storeTheme(theme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') || 'dark';
  applyTheme(current === 'dark' ? 'light' : 'dark');
}

function initTheme() {
  const stored = getStoredTheme();
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  applyTheme(stored || (prefersDark ? 'dark' : 'light'));

  const btn = document.getElementById('themeToggle');
  if (btn) btn.addEventListener('click', toggleTheme);
}

document.addEventListener('DOMContentLoaded', initTheme);

window.Theme = { init: initTheme, apply: applyTheme, toggle: toggleTheme };
