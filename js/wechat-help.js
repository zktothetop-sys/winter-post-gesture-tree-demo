// A small classic script: independent of WebGL, ES modules, camera and login.
(function () {
  'use strict';
  var ua = navigator.userAgent || '';
  if (!/MicroMessenger/i.test(ua)) return;
  var isApple = /iP(?:hone|ad|od)/i.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var browser = isApple ? 'Safari' : '系统浏览器';
  var help = document.getElementById('wx-help');
  var tip = document.getElementById('wx-tip');
  var note = document.getElementById('load-note');
  var copy = document.getElementById('wx-copy');
  var input = document.getElementById('wx-address');
  var status = document.getElementById('wx-copy-status');
  if (!help || !tip || !copy || !input || !status) return;
  var target = window.location.origin + window.location.pathname;
  tip.textContent = '点微信右上角「…」，选「在浏览器打开」' +
      (isApple ? '，再选 Safari（如有提示）' : '') +
      '。没有这个选项，可复制下方链接到' + browser + '。';
  if (note) note.textContent = '若一直没有画面：点微信右上角「…」选「在浏览器打开」，或复制链接到' + browser + '。';
  help.hidden = false;
  function manualCopy() {
    input.hidden = false;
    input.value = target;
    input.focus();
    input.select();
    status.textContent = '请长按链接复制，再粘贴到' + browser + '地址栏。';
  }
  copy.addEventListener('click', function () {
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) return manualCopy();
      navigator.clipboard.writeText(target).then(function () {
        input.hidden = true;
        status.textContent = '链接已复制，请粘贴到' + browser + '地址栏。';
      }, manualCopy);
    } catch (_) { manualCopy(); }
  });
  if (!window.MutationObserver) return;
  var root = document.documentElement;
  function onCameraChange() {
    var code = root.dataset.cameraEvent || '';
    if (code === 'READY' || code === 'REQUEST') { help.open = false; }
    else if (code === 'NO_CAMERA_API' || code === 'DETECT_ERROR' || /^(CAMERA_|MODEL_)/.test(code)) {
      help.open = root.dataset.cameraSource !== 'auto';
    }
  }
  new MutationObserver(onCameraChange).observe(root, {attributes:true, attributeFilter:['data-camera-event']});
  onCameraChange();
}());
