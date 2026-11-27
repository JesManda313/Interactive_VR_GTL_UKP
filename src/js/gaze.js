// gaze.js — seleksi objek VR lewat gaze cursor (titik tengah layar) + raycaster A-Frame.
import { handleOption, startVrPlayback } from './scenario.js'; // jawab kuis + mulai video VR.
import { backToModeSelection, backToModules } from './navigation.js'; // navigasi kembali.
import { store } from './store.js'; // cek modul kalibrasi.
// import { testOnVideoStart } from '../testing/instrument.js'; // T0 pengukuran video start. (dinonaktifkan sementara)

// findGazeCursors(): ambil semua .gaze-cursor; di VR ada 2 scene jadi harus cek dua-duanya.
// root default document agar bisa dipersempit ke satu mount saat testing.
export function findGazeCursors(root = document) {
  if (!root) return []; // root null -> array kosong agar loop aman.
  return Array.from(root.querySelectorAll('.gaze-cursor')); // NodeList -> Array agar bisa for..of.
}

// triggerSelectFromGaze(): klik objek yang sedang ditatap (opsi kuis / tombol kembali / gerbang START).
export function triggerSelectFromGaze(event) {
  const cursors = findGazeCursors();

  if (!cursors.length) {
    console.warn('[VR Remote] Tidak ada gaze cursor ditemukan.');
    return;
  }

  for (const cursor of cursors) { // cek mata kiri dulu, kalau tidak kena baru mata kanan.
    if (!cursor.components || !cursor.components.raycaster) {
      continue; // A-Frame belum siap -> skip cursor ini.
    }

    const intersectedEls = cursor.components.raycaster.intersectedEls || []; // objek yang kena sinar tatapan.
    console.log('[VR Remote] cursor', cursor, 'intersectedEls', intersectedEls.length);

    intersectedEls.slice(0, 3).forEach((el, i) => {
      let sceneId = '';
      try {
        sceneId = el.closest?.('a-scene')?.id ?? ''; // untuk tahu ini mata kiri atau kanan.
      } catch { /* abaikan */ }
      console.log(`[VR Remote] DIAG hit[${i}]:`, {
        tag: el.tagName,
        cls: el.className,
        visible: el.getAttribute?.('visible'),
        pos: el.getAttribute?.('position'),
        scene: sceneId,
        dataset: { ...el.dataset }, // berisi data-option-index/next/consequence.
      });
    });

    const hit = intersectedEls[0]; // objek paling depan saja.
    if (!hit) {
      continue; // tidak menatap apa-apa -> coba cursor mata sebelahnya.
    }

    let target = hit;
    while ( // naik ke parent: raycaster bisa kena anak (teks/gambar), bukan container yang diklik.
      target
      && !target.classList.contains('quiz-option')
      && !target.classList.contains('world-back-button')
      && !target.classList.contains('vr-start-gate')
    ) {
      target = target.parentElement;
    }

    if (target && target.classList.contains('quiz-option')) {
      console.log('[VR Remote] opsi ditemukan:', target.dataset.optionIndex, target.dataset.next, target.dataset.consequence);
      handleOption(target); // jawab kuis dengan elemen yang ditemukan.
      return; // satu aksi per tekan, hindari dobel jawab.
    }

    if (target && target.classList.contains('world-back-button')) {
      console.log('[VR Remote] tombol kembali ditemukan, kembali...');
      if (store.activeModule?.type === 'calibration') { // kalibrasi -> ke daftar modul, bukan pilih mode.
        backToModules();
      } else {
        backToModeSelection();
      }
      return;
    }

    if (target && target.classList.contains('vr-start-gate')) {
      console.log('[VR Remote] gerbang START ditemukan, memutar video...');
      // testOnVideoStart(); // (dinonaktifkan sementara)
      startVrPlayback(); // tutup gate + play.
      return;
    }
  }

  console.warn('[VR Remote] Tidak menemukan opsi quiz / tombol kembali / gerbang START di gaze cursor. Pastikan kursor mengarah ke target.');
}
