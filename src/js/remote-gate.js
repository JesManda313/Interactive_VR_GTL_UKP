// remote-gate.js: gerbang konfirmasi remote Bluetooth sebelum masuk VR.
// Pairing tetap lewat Pengaturan HP; app hanya membaca navigator.getGamepads().

const SKIP_KEY = 'gtl_skip_remote_gate_v1';

// shouldSkipRemoteGate(): TRUE bila user memilih "jangan tampilkan lagi".
export function shouldSkipRemoteGate() {
  try {
    return localStorage.getItem(SKIP_KEY) === '1';
  } catch {
    return false;
  }
}

function setSkipRemoteGate(skip) {
  try {
    if (skip) localStorage.setItem(SKIP_KEY, '1');
    else localStorage.removeItem(SKIP_KEY);
  } catch { /* abaikan */ }
}

// detectedGamepadName(): nama gamepad pertama yang terdeteksi, atau null.
export function detectedGamepadName() {
  try {
    const pads = navigator.getGamepads?.() ?? [];
    for (const p of pads) {
      if (p?.connected) return p.id || 'Remote';
    }
  } catch { /* abaikan */ }
  return null;
}

// confirmRemoteBeforeVr(): tampilkan modal remote, panggil onContinue/onCancel sesuai aksi.
export function confirmRemoteBeforeVr({ onContinue, onCancel } = {}) {
  if (shouldSkipRemoteGate()) {
    onContinue?.();
    return;
  }
  const popup = document.getElementById('remotePopup');
  if (!popup) {
    onContinue?.();
    return;
  }
  // Pindahkan modal ke <body> sekali; display:none di ancestor #modeScreen
  // ikut menyembunyikan modal fixed (termasuk saat dibuka dari home).
  if (popup.parentElement !== document.body) {
    document.body.appendChild(popup);
  }
  // Cegah dobel-buka saat klik cepat.
  if (!popup.classList.contains('hidden')) return;
  const status = document.getElementById('remoteDetectStatus');
  const skipBox = document.getElementById('remoteSkipCheckbox');
  const found = detectedGamepadName();
  if (status) {
    status.textContent = found
      ? `✓ Remote terdeteksi: ${found}`
      : 'Belum terdeteksi => ikuti langkah di bawah, lalu tekan Lanjut.';
    status.classList.toggle('good', !!found);
  }
  if (skipBox) skipBox.checked = false;

  document.getElementById('remoteContinue').onclick = () => {
    setSkipRemoteGate(!!skipBox?.checked);
    popup.classList.add('hidden');
    cleanup();
    onContinue?.();
  };
  const cancel = () => {
    popup.classList.add('hidden');
    cleanup();
    onCancel?.();
  };
  document.getElementById('remoteCancel').onclick = cancel;
  const onBackdrop = (e) => {
    if (e.target === popup) cancel();
  };
  popup.addEventListener('click', onBackdrop);
  function cleanup() {
    popup.removeEventListener('click', onBackdrop);
  }
  popup.classList.remove('hidden');
}
