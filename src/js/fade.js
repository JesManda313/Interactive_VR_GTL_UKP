// fade.js: overlay fade untuk transisi halus antar segmen (mobile + VR); tanpa import agar bebas circular.

// getFadeOverlay(): elemen overlay fade per mode ('mobile' -> elemen/array, 'vr' -> array panel, lain -> null).
export function getFadeOverlay(mode) {
  if (mode === 'mobile') {
    // Mobile punya 2 overlay (360 di luar wrap, flat di dalam wrap); yang display:none tidak terlihat.
    const all = [...document.querySelectorAll('.mobile-fade-overlay')];
    if (all.length) return all;
    return document.getElementById('mobileFadeOverlay');
  }

  if (mode === 'vr') {
    return [...document.querySelectorAll('.vr-fade-panel')]; // spread: NodeList -> Array agar bisa .forEach/.map.
  }

  return null;
}

// setFadeMessage(): set teks pesan lalu aktifkan overlay fade pada mode terkait.
export function setFadeMessage(mode, message) {
  const overlays = getFadeOverlays(mode);

  overlays.forEach((overlay) => {
    const textEl = overlay.querySelector('.fade-message');
    if (textEl) textEl.textContent = message; // guard bila struktur HTML berubah.
    overlay.classList.add('active');
  });
}

// getFadeOverlays(): normalisasi hasil getFadeOverlay jadi array agar pemanggil cukup satu pola loop.
export function getFadeOverlays(mode) {
  const overlay = getFadeOverlay(mode);
  if (!overlay) return []; // null -> [] agar .forEach aman.
  return Array.isArray(overlay) ? overlay : [overlay]; // samakan bentuk tunggal/jamak.
}

// fadeOverlay(): transisi opacity overlay (0 transparan, 1 hitam); Promise selesai saat
// transisi atau timeout.
export function fadeOverlay(mode, opacity) {
  return new Promise((resolve) => { // Promise agar transisi CSS bisa di-await.
    const overlays = getFadeOverlays(mode);
    if (!overlays.length) { // tidak ada overlay: langsung selesai agar tidak hang.
      resolve();
      return;
    }

    // 'active' mengatur display/pointer-events; opacity diatur via style di bawah.
    overlays.forEach((overlay) => {
      overlay.classList.toggle('active', opacity === 1);
    });

    // resolve saat animasi opacity benar-benar selesai.
    const handleTransitionEnd = (event) => {
      if (event.propertyName === 'opacity') { // hanya transisi opacity yang relevan.
        overlays.forEach((overlay) => {
          overlay.removeEventListener('transitionend', handleTransitionEnd); // hapus agar tidak resolve dobel.
        });
        resolve();
      }
    };

    overlays.forEach((overlay) => {
      overlay.addEventListener('transitionend', handleTransitionEnd);
    });
    // rAF agar browser sempat deteksi perubahan opacity dan animasi tidak skip.
    requestAnimationFrame(() => {
      overlays.forEach((overlay) => {
        overlay.style.opacity = opacity.toString(); // style.opacity butuh string.
      });
    });

    // fallback 2 detik bila transitionend tidak datang (tab hidden / CSS mati).
    setTimeout(() => {
      overlays.forEach((overlay) => {
        overlay.removeEventListener('transitionend', handleTransitionEnd);
      });
      resolve();
    }, 2000);
  });
}

// getTransitionMessage(): pesan transisi singkat dari tipe skenario; async agar konsisten Promise.
export async function getTransitionMessage(scenario) {
  if (!scenario) {
    return '';
  }

  const title = scenario.title || 'Segmen baru'; // fallback agar selalu ada teks.
  if (scenario.type === 'consequence') {
    return `Konsekuensi: ${title}`;
  }

  return `Masuk ke: ${title}`;
}
