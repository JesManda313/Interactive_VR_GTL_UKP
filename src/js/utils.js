// utils.js: helper teks umum tanpa import (aman dari circular import).

// safeText(): sanitasi nilai untuk HTML/atribut; null/undefined jadi string kosong.
// Escape & lebih dulu agar entitas hasil escape tidak ter-escape dobel.
export function safeText(value) {
  return String(value ?? '') // null/undefined -> ''
    .replace(/&/g, '&amp;') // & harus pertama agar tidak dobel
    .replace(/"/g, '&quot;') // aman di atribut HTML
    .replace(/</g, '&lt;') // cegah tag terbentuk
    .replace(/>/g, '&gt;');
}

// showToast(): toast global non-blocking, satu elemen #appToast dipakai ulang.
export function showToast(message, ms = 2600) {
  let el = document.getElementById('appToast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'appToast';
    el.className = 'app-toast';
    document.body.appendChild(el);
  }
  el.textContent = String(message ?? '');
  el.classList.add('show');
  window.clearTimeout(el._hideTimer);
  el._hideTimer = window.setTimeout(() => el.classList.remove('show'), ms);
}
