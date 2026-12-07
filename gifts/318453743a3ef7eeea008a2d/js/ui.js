// Keep live camera status available to screen readers without adding visible buttons.
let statusEl;
export function initUI() { statusEl=document.getElementById('status-info'); }
export function setStatus(text) { if(statusEl && statusEl.textContent!==text)statusEl.textContent=text; }
export function setDebug() {}
export function hideLoader() { const el=document.getElementById('loader'); if(el)el.hidden=true; }
