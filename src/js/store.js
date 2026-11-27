// store.js — state bersama & konstanta; tanpa import agar tidak ada circular import.

// MODULES_URL: alamat manifest modul; public/ disajikan di root oleh Vite/Capacitor.
export const MODULES_URL = '/content/modules.json';

// CALIBRATION_STORAGE_KEY: kunci localStorage kalibrasi; suffix _v2 agar data format lama tidak merusak app.
export const CALIBRATION_STORAGE_KEY = 'gtlvr_calibration_v2';

// B/Y/CONFIRM_BUTTON_INDEX: nomor tombol remote BT (kiri, kanan, confirm).
export const B_BUTTON_INDEX = 1;
export const Y_BUTTON_INDEX = 9;
export const CONFIRM_BUTTON_INDEX = 0;

// store: objek global berisi status aplikasi saat ini.
export const store = {
  // modules: daftar modul dari modules.json; activeModule: modul yang sedang dibuka.
  modules: [],
  activeModule: null,

  // scenarios: daftar segmen modul aktif; scenarioMap: lookup id -> skenario O(1); activeScenarioId: segmen aktif.
  scenarios: [],
  scenarioMap: new Map(),
  activeScenarioId: null,

  // activeMode: mode aktif 'vr'/'mobile'/null -> cara render dan izin remote BT.
  activeMode: null,

  // shouldShowQuizImmediately: tampilkan kuis langsung setelah video konsekuensi, tanpa ulang video decision.
  shouldShowQuizImmediately: false,

  // awaitMobileGuide: video di-pause sampai user menutup modal panduan mobile.
  awaitMobileGuide: false,

  // calibration: geser gambar VR kiri/kanan (px) agar tidak double.
  // previousCalibrationButtons: status tombol frame lalu untuk edge detection.
  calibration: {
    leftX: 0,
    leftY: 0,
    rightX: 0,
    rightY: 0,
  },
  selectedCalibrationEye: 'left',
  previousCalibrationButtons: [],

  // gamepadIndex: index remote BT (null = belum terhubung); prevButtonPressed: edge detection confirm.
  gamepadIndex: null,
  prevButtonPressed: false,
};
