import './style.css';
import { og } from '@opengamehq/sdk';

let readySent = false;
let fatalVisible = false;
let hostPaused = false;
let bootTimer = 0;

function markReady() {
  if (readySent) return;
  readySent = true;
  window.clearTimeout(bootTimer);
  document.getElementById('boot-status').hidden = true;
  try {
    og.ready();
  } catch {
    // The game remains playable when the OpenGame host is unavailable.
  }
}

function showFatal(error) {
  if (fatalVisible) return;
  fatalVisible = true;

  const panel = document.getElementById('fatal');
  const message = document.getElementById('fatal-message');
  const detail = error instanceof Error ? error.message : String(error ?? 'Unknown startup error');
  message.textContent = detail
    ? `Something went wrong while the game was starting. ${detail}`
    : 'Something went wrong while the game was starting.';
  panel.hidden = false;
  document.getElementById('fatal-reload').addEventListener('click', () => location.reload(), { once: true });
  markReady();
}

// Start the host handshake immediately without making the first frame wait for it.
try {
  const init = og.init();
  if (init && typeof init.catch === 'function') init.catch(() => {});
} catch {
  // Standalone play is supported even when host initialization is unavailable.
}

try {
  og.onPause((paused) => {
    hostPaused = Boolean(paused);
    window.dispatchEvent(new CustomEvent('opengame-pause', { detail: hostPaused }));
  });
} catch {
  // The browser's visibility and focus events still pause the game.
}

window.addEventListener('error', (event) => showFatal(event.error || event.message));
window.addEventListener('unhandledrejection', (event) => showFatal(event.reason));

bootTimer = window.setTimeout(() => {
  showFatal(new Error('The game took too long to load. Reload to try again.'));
}, 10000);

import('./game.js')
  .then(({ startGame }) => {
    if (fatalVisible) return;
    return startGame({ onFirstFrame: markReady, openGame: og, initiallyPaused: hostPaused });
  })
  .catch(showFatal);
