# Folder pengujian — response time & latency aplikasi

Folder ini terpisah dari kode aplikasi utama. Semua logika pengukuran ada di sini.
Aplikasi hanya memanggil hook satu baris; tidak ada perhitungan di file aplikasi.
Cara melepas ada di bagian 8.

## 1. Cara mengaktifkan

### Browser (Vite)

```text
http://localhost:5173/?test=1
```

Flag disimpan di `localStorage`, jadi tetap aktif setelah reload.

Nonaktifkan:

```text
http://localhost:5173/?test=0
```

### APK (Capacitor)

Buka `chrome://inspect` dari laptop, pilih WebView aplikasi, lalu jalankan:

```js
localStorage.setItem('gtl_test_mode_v1', '1');
location.reload();
```

Nonaktifkan:

```js
localStorage.removeItem('gtl_test_mode_v1');
location.reload();
```

## 2. Yang diukur

| Parameter | Rumus | Titik |
|---|---|---|
| Response time | T1 − T0 | input diterima -> feedback selesai disiapkan |
| Latency aplikasi | T2 − T0 | input diterima -> callback `requestAnimationFrame` berikutnya |
| Waktu tunggu frame | T2 − T1 | turunan, bukan parameter baru |
| Video start | frame pertama − T0 | `requestVideoFrameCallback()` |
| Transisi segmen | scene baru siap − T0 | termasuk jeda desain 1200 ms |
| Transisi tanpa jeda desain | scene baru siap − T1 | `afterDesignMs` |
| Paint estimate | rAF kedua − T0 | kolom tambahan, bukan parameter utama |

Catatan penting:

- T2 adalah **frame dijadwalkan**, bukan waktu gambar benar-benar tampil.
- **MTP (motion-to-photon) tidak diukur** di sini. MTP memerlukan kamera kecepatan tinggi.
- Untuk remote Bluetooth, T0 adalah saat aplikasi mendeteksi tombol (polling per frame),
  jadi latensi transport Bluetooth tidak termasuk.
- Jeda 1200 ms sebelum pindah segmen adalah desain aplikasi, bukan latency.
  Nilai `transitionMs` mencakupnya; `afterDesignMs` tidak.

## 3. Skenario

1. Memilih jawaban via gaze + remote Bluetooth.
2. Memilih jawaban via tap (mobile).
3. Memilih jawaban via keyboard/klik canvas (fallback laptop).
4. Menampilkan feedback benar/salah (otomatis tercatat dalam trial jawaban).
5. Memulai video 360° dari gerbang START VR.
6. Berpindah segmen setelah menjawab.

## 4. Cara mengambil data

1. Aktifkan test mode.
2. Buka modul -> pilih mode VR/mobile.
3. Lakukan interaksi seperti biasa.
4. HUD kiri bawah menampilkan hasil terakhir dan ringkasan.
5. Setelah selesai, tekan **Copy** untuk menyalin CSV, atau pakai
   `__GTL_TEST__.download()` dari console untuk mengunduhnya.
6. Untuk 30 percobaan per kondisi, ulangi langkah 3. Data lama tetap tersimpan
   sampai tombol **Reset** ditekan atau halaman di-reload.

HUD bisa disembunyikan dengan `Ctrl+Shift+H`.

## 5. Console API

```js
__GTL_TEST__.state()     // snapshot lengkap
__GTL_TEST__.csv()       // string CSV
__GTL_TEST__.summary()   // tabel statistik
__GTL_TEST__.download()  // unduh CSV
__GTL_TEST__.copy()      // salin CSV ke clipboard
__GTL_TEST__.reset()     // hapus data
__GTL_TEST__.enable()
__GTL_TEST__.disable()
```

## 6. Kolom CSV

```text
session_id, trial, timestamp, type, scenario, source, mode, module_id,
segment_id, from_segment_id, response_ms, latency_ms, frame_wait_ms,
paint_est_ms, video_start_ms, transition_ms, after_design_ms,
design_delay_ms, fps, notes, build_version, user_agent, screen, dpr,
hardware_concurrency
```

`type` berisi:

- `interaction` — jawaban -> feedback
- `video-start` — START -> frame video pertama
- `transition` — jawaban -> segmen baru siap

## 7. Batasan yang perlu ditulis di skripsi

- Pengukuran dilakukan pada sisi aplikasi/browser.
- T2 bukan waktu foton sampai ke mata.
- Latensi Bluetooth, compositor, dan scanout layar tidak termasuk.
- Untuk hasil yang adil, gunakan build `npm run preview` atau APK, bukan `npm run dev`.
- Catat perangkat, mode, dan FPS saat pengujian.

## 8. Cara melepas instrumentasi

1. Hapus folder `src/testing/`.
2. Di `src/main.js`, hapus import `initTesting, testOnKeyboardInput, testOnCanvasClick`
   dan panggilan `initTesting()` serta dua panggilan hook input.
3. Di `src/js/scenario.js`, hapus import hook dan panggilan `testOnTap`,
   `testOnFeedbackPrepared`, `testOnRenderStart`, `testOnRenderReady`,
   `testOnVideoStart`.
4. Di `src/js/gaze.js`, hapus import dan panggilan `testOnVideoStart`.
5. Di `src/js/vr-player.js`, hapus import dan panggilan `testOnRemoteEdge`.
6. Jalankan `npm run build` untuk memastikan tidak ada referensi tersisa.

Semua perubahan aplikasi hanya berupa import + satu baris panggilan, jadi aman
dihapus tanpa mengubah alur aplikasi.
