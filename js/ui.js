import { handleImageUpload } from './photos.js';

let statusEl, debugEl;
export function initUI() {
    statusEl = document.getElementById('status-info');
    debugEl = document.getElementById('debug-info');
    const input = document.getElementById('file-input');
    if (input) {
        input.disabled = false;
        input.addEventListener('change', handleImageUpload);
    }
}
export function setStatus(message) {
    const el = statusEl || document.getElementById('status-info');
    if (el && el.textContent !== message) el.textContent = message;
}
export function setDebug(message) {
    if (debugEl && !debugEl.hidden && debugEl.textContent !== message)
        debugEl.textContent = message;
}
export function hideLoader() {
    const el = document.getElementById('loader');
    if (el) el.hidden = true;
}
