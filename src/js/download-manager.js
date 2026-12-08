// download-manager.js: unduh paket video/gambar modul via Drive ke storage lokal
// (native + fallback fetch web); URI lokal dimutasi ke scenario agar engine playback tak berubah.
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { showToast } from './utils.js';
import { md5OfPath } from './md5.js';

// TODO: kunci API key ke Android (package + SHA-1) setelah APK pilot teruji; key di bundle bisa diekstrak.
const DRIVE_API_KEY = 'AIzaSyC3KEiGmCBxNzShaOhJCCh5M9yyhSkhOPw';

const STATE_KEY = 'gtl_downloads_v1';
const CHUNK_SIZE = 4 * 1024 * 1024; // 4 MB per chunk
const CHUNK_RETRIES = 3;

// cancelled: flag pembatalan global; native tak bisa abort mid-file, jadi berhenti antar file/chunk.
let cancelled = false;

// cancelDownloads(): set flag agar loop unduhan berhenti di batas aman.
export function cancelDownloads() {
  cancelled = true;
}

// baca status unduhan dari localStorage (fallback {} bila JSON rusak).
// ngecek dengan baca apa saja yang sudah terdownload di storage spy tdk ada ngunduh ulang
function readState() {
  try {
    return JSON.parse(localStorage.getItem(STATE_KEY) ?? '{}');
  } catch {
    return {};
  }
}

// simpan status unduhan; gagal simpan hanya warning, bukan crash.
function writeState(state) {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn('Gagal menyimpan status unduhan:', error);
  }
}

// listRemoteScenarios(): skenario yang punya paket remote.fileId (perlu diunduh).
export function listRemoteScenarios(scenarios) {
  return (scenarios ?? []).filter((s) => s?.remote?.fileId);
}

// uniqueRemotes(): kelompokkan skenario per fileId Drive agar satu file hanya diunduh sekali.
export function uniqueRemotes(scenarios) {
  const map = new Map();
  for (const s of listRemoteScenarios(scenarios)) {
    const id = String(s.remote.fileId);
    if (!map.has(id)) map.set(id, { remote: s.remote, scenarios: [] });
    map.get(id).scenarios.push(s);
  }
  return [...map.values()];
}

// localPathFor(): path downloads/v1/<fileId>.<ext>; ekstensi dari fileName agar player tahu tipe berkas.
function localPathFor(remote) {
  const safeId = String(remote.fileId).replace(/[^A-Za-z0-9_-]/g, '');
  const extMatch = /\.([A-Za-z0-9]+)$/.exec(String(remote.fileName ?? ''));
  const ext = extMatch ? `.${extMatch[1].toLowerCase()}` : '.mp4';
  return `downloads/v1/${safeId}${ext}`;
}

// ngumpulin semua gambar remote yg dipake di overlay kemudian dikelompokkan berdasarkan fileId
export function collectImageRemotes(scenarios) {
  const map = new Map();
  const push = (remote, o, s) => {
    if (!remote?.fileId) return;
    const id = String(remote.fileId);
    if (!map.has(id)) map.set(id, { remote, overlays: [], scenario: s });
    if (!map.get(id).overlays.includes(o)) map.get(id).overlays.push(o);
  };
  for (const s of scenarios ?? []) {
    for (const o of s?.overlays ?? []) {
      if (o?.imageRemote) push(o.imageRemote, o, s);
      if (Array.isArray(o?.images)) {
        for (const im of o.images) push(im?.imageRemote, o, s);
      }
    }
  }
  return [...map.values()];
}

// assignImageUri(): isi URI lokal ke semua slot gambar berfileId sama (localImage / images[]).
function assignImageUri(overlay, remote, uri) {
  const fid = String(remote.fileId);
  if (overlay?.imageRemote && String(overlay.imageRemote.fileId) === fid) {
    overlay.localImage = uri;
  }
  if (Array.isArray(overlay?.images)) {
    for (const im of overlay.images) {
      if (im?.imageRemote && String(im.imageRemote.fileId) === fid) {
        im.localImage = uri;
      }
    }
  }
}

// overlayImagesResolved(): true bila semua slot gambar overlay sudah punya URI lokal.
export function overlayImagesResolved(o) {
  if (o?.imageRemote?.fileId && !o.localImage) return false;
  if (Array.isArray(o?.images)) {
    for (const im of o.images) {
      if (im?.imageRemote?.fileId && !im.localImage) return false;
    }
  }
  return true;
}

// applyImageUris(): isi URI lokal ke overlay yang gambarnya sudah terunduh.
export async function applyImageUris(scenarios) {
  for (const { remote, overlays } of collectImageRemotes(scenarios)) {
    if (await isFileReady(remote)) {
      const uri = await localImageDataUrl(remote);
      overlays.forEach((o) => {
        assignImageUri(o, remote, uri);
      });
    }
  }
}

// safeIdOf(): sanitasi fileId jadi nama file aman (cegah path traversal).
function safeIdOf(fileId) {
  return String(fileId).replace(/[^A-Za-z0-9_-]/g, '');
}

// purgeOrphanDownloads(): hapus file/state yang fileId-nya tak dirujuk manifest;
// dipanggil saat buka modul agar storage tidak penuh file yatim.
export async function purgeOrphanDownloads(scenarios) {
  const referenced = new Set(uniqueRemotes(scenarios).map((g) => safeIdOf(g.remote.fileId)));
  collectImageRemotes(scenarios).forEach((g) => referenced.add(safeIdOf(g.remote.fileId)));
  let removed = 0;
  try {
    const listing = await Filesystem.readdir({ path: 'downloads/v1', directory: Directory.Data });
    for (const name of listing.files.map((f) => f.name)) {
      const m = /^([A-Za-z0-9_-]+)\.[A-Za-z0-9]+$/.exec(name ?? '');
      if (m && !referenced.has(m[1])) {
        try {
          await Filesystem.deleteFile({ path: `downloads/v1/${name}`, directory: Directory.Data });
          removed += 1;
        } catch { /* abaikan per file */ }
      }
    }
  } catch { /* folder belum ada -> tidak ada yatim */ }

  const state = readState();
  let touched = false;
  for (const fileId of Object.keys(state)) {
    if (!referenced.has(safeIdOf(fileId))) {
      delete state[fileId];
      touched = true;
    }
  }
  if (touched) writeState(state);
  return removed;
}

// isFileReady(): cek versi state + ukuran di disk cocok (file lengkap dan up-to-date).
async function isFileReady(remote) {
  const state = readState();
  const entry = state[remote.fileId];
  if (!entry || entry.version !== remote.version) return false;
  try {
    const stat = await Filesystem.stat({
      path: localPathFor(remote),
      directory: Directory.Data,
    });
    return Number(stat.size) === expectedStoredSize(Number(remote.size));
  } catch {
    return false;
  }
}

// expectedStoredSize(): ukuran tersimpan; web base64 4*ceil(n/3), native byte mentah.
function expectedStoredSize(total) {
  if (Capacitor.getPlatform() === 'web') return Math.ceil(total / 3) * 4;
  return total;
}

// missingRemotes(): skenario remote yang filenya belum lengkap di perangkat.
export async function missingRemotes(scenarios) {
  const out = [];
  for (const { remote, scenarios: group } of uniqueRemotes(scenarios)) {
    if (!(await isFileReady(remote))) out.push(...group);
  }
  return out;
}

// blobUrlCache: cache blob URL web agar blob tidak dibuat ganda.
const blobUrlCache = new Map();

// localFileUri(): URI video lokal siap putar (blob URL di web, file URL native);
// mendapatkan alamat file lokal agar dapat digunakan oleh sistem playback
export async function localFileUri(remote, mime = 'video/mp4') {
  if (Capacitor.getPlatform() === 'web') {
    const cacheKey = `${remote.fileId}:${mime}`;
    if (blobUrlCache.has(cacheKey)) return blobUrlCache.get(cacheKey);
    const { data } = await Filesystem.readFile({ // baca file lokal
      path: localPathFor(remote),
      directory: Directory.Data,
    });
    // konversi base64 ke blob URL agar bisa diputar di <video> / WebGL; blob URL tidak bisa di-cache di webview lama.
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
    blobUrlCache.set(cacheKey, url);
    return url;
  }
  const { uri } = await Filesystem.getUri({
    path: localPathFor(remote),
    directory: Directory.Data,
  });
  return Capacitor.convertFileSrc(uri);
}

// mimeForFile(): MIME gambar dari ekstensi fileName (default jpeg).
function mimeForFile(remote) {
  const ext = /\.([A-Za-z0-9]+)$/.exec(String(remote.fileName ?? ''))?.[1]?.toLowerCase();
  if (ext === 'png') return 'image/png';
  if (ext === 'svg') return 'image/svg+xml';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  return 'image/jpeg';
}

// dataUrlCache: cache data-URL gambar kecil; tekstur WebGL menolak blob: di sebagian environment.
const dataUrlCache = new Map();

// localImageDataUrl(): data-URL base64 gambar lokal (ramah WebGL, cache hemat baca file).
export async function localImageDataUrl(remote) {
  const fid = String(remote.fileId);
  if (dataUrlCache.has(fid)) return dataUrlCache.get(fid);
  const { data } = await Filesystem.readFile({
    path: localPathFor(remote),
    directory: Directory.Data,
  });
  const url = `data:${mimeForFile(remote)};base64,${data}`;
  dataUrlCache.set(fid, url);
  return url;
}

// applyLocalVideos(): mutasi scenario.video ke URI lokal untuk file yang sudah terunduh.
export async function applyLocalVideos(scenarios) {
  for (const { remote, scenarios: group } of uniqueRemotes(scenarios)) {
    if (await isFileReady(remote)) {
      const uri = await localFileUri(remote);
      group.forEach((s) => {
        s.video = uri;
      });
    }
  }
}

// createStreamingBase64(): encoder base64 streaming; sisa 1-2 byte di-carry agar padding hanya di akhir.
function createStreamingBase64() {
  let carry = new Uint8Array(0);
  const SLICE = 0x8000;
  function encodeBytes(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += SLICE) {
      binary += String.fromCharCode(...bytes.subarray(i, i + SLICE));
    }
    return btoa(binary);
  }
  return {
    push(buffer, flush) {
      const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
      const combined = new Uint8Array(carry.length + bytes.length);
      combined.set(carry);
      combined.set(bytes, carry.length);
      const cut = flush ? combined.length : combined.length - (combined.length % 3);
      const out = encodeBytes(combined.subarray(0, cut));
      carry = Uint8Array.from(combined.subarray(cut));
      return out;
    },
    reset() {
      carry = new Uint8Array(0);
    },
  };
}

// remoteUrl(): URL Drive alt=media; acknowledgeAbuse=true agar file kena flag scan tetap terunduh.
function remoteUrl(fileId) {
  return `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&acknowledgeAbuse=true&key=${DRIVE_API_KEY}`;
}

// formatMB(): byte ke label MB satu desimal (pembagi 1048576).
function formatMB(bytes) {
  return `${(Number(bytes) / 1048576).toFixed(1)} MB`;
}

// downloadOne(): unduh satu file (native downloadFile, web fetch), verifikasi ukuran, simpan state;
// mkdir induk wajib karena plugin tidak membuat folder otomatis (ENOENT).
async function downloadOne(remote, onProgress) {
  const path = localPathFor(remote);
  const total = Number(remote.size);
  onProgress?.({ loaded: 0, total });

  if (Capacitor.getPlatform() === 'web') {
    await downloadOneWebFetch(remote, onProgress);
  } else {
    // mkdir wajib: downloadFile native tidak membuat folder induk (ENOENT).
    try {
      await Filesystem.mkdir({
        path: 'downloads/v1',
        directory: Directory.Data,
        recursive: true,
      });
    } catch (error) {
      // abaikan 'sudah ada'; kegagalan nyata ketahuan saat stat.
      if (!String(error?.message ?? '').toLowerCase().includes('exist')) {
        console.warn('mkdir unduhan:', error?.message ?? error);
      }
    }
    try {
      await Filesystem.deleteFile({ path, directory: Directory.Data });
    } catch { /* belum ada -> abaikan */ }

    const url = remoteUrl(remote.fileId);
    const listener = await Filesystem.addListener('progress', (event) => {
      if (event?.url === url) {
        onProgress?.({
          loaded: Number(event.bytes) || 0,
          total: Number(event.contentLength) || total,
        });
      }
    });
    try {
      await Filesystem.downloadFile({
        url,
        path,
        directory: Directory.Data,
        recursive: true,
        progress: true,
      });
    } catch (error) {
      throw new Error(`Unduhan native gagal: ${error?.message ?? error}`);
    } finally {
      try {
        await listener.remove();
      } catch { /* abaikan */ }
    }
  }

  // verifikasi ukuran akhir (web menyimpan base64).
  const stat = await Filesystem.stat({ path, directory: Directory.Data });
  if (Number(stat.size) !== expectedStoredSize(total)) {
    throw new Error(`Ukuran tidak cocok (${formatMB(stat.size)} vs ${formatMB(total)}). Coba lagi.`);
  }

  // verifikasi integritas: MD5 byte asli dari manifest (md5Checksum Drive).
  // Berlaku untuk semua file yang selesai diunduh (video + gambar). Di web dilewati.
  // Gagal = file dihapus dan state dihapus agar attempt berikutnya mengunduh ulang.
  if (remote.md5) {
    const actual = await md5OfPath(path);
    const expected = String(remote.md5).toLowerCase().trim();
    if (actual !== null && actual !== expected) {
      try {
        await Filesystem.deleteFile({ path, directory: Directory.Data });
      } catch { /* abaikan: file memang ingin dihapus */ }
      const brokenState = readState();
      delete brokenState[remote.fileId];
      writeState(brokenState);
      throw new Error(`MD5 tidak cocok (${remote.fileName ?? 'file'}). File dihapus, silakan unduh lagi.`);
    }
  }

  const state = readState();
  state[remote.fileId] = { version: remote.version, size: total, at: Date.now() };
  writeState(state);
}

// downloadOneWebFetch(): fallback web fetch per chunk 4 MB + retry; selalu mulai dari nol
// agar sambungan base64 valid (tanpa resume antar-sesi).
async function downloadOneWebFetch(remote, onProgress) {
  const path = localPathFor(remote);
  const total = Number(remote.size);
  const encoder = createStreamingBase64();

  try {
    await Filesystem.deleteFile({ path, directory: Directory.Data });
  } catch { /* belum ada -> abaikan */ }

  let loaded = 0;
  let firstChunk = true;
  onProgress?.({ loaded, total });

  while (loaded < total) {
    if (cancelled) throw new Error('dibatalkan');
    const end = Math.min(loaded + CHUNK_SIZE - 1, total - 1);

    let lastError = null;
    for (let attempt = 1; attempt <= CHUNK_RETRIES; attempt += 1) {
      try {
        const response = await fetch(remoteUrl(remote.fileId), {
          headers: { Range: `bytes=${loaded}-${end}` },
        });
        if (response.status === 403 || response.status === 404) {
          const text = await response.text().catch(() => '');
          throw new Error(`Drive menolak (${response.status}). Kuota habis / kunci / sharing bermasalah. ${text.slice(0, 120)}`);
        }
        if (response.status !== 206 && !(loaded === 0 && response.status === 200)) {
          throw new Error(`Respons tak terduga: HTTP ${response.status}`);
        }
        const buffer = await response.arrayBuffer();
        if (!buffer.byteLength) throw new Error('Chunk kosong, coba lagi.');
        const want = end - loaded + 1;
        if (response.status === 200) {
          // server mengabaikan Range: tulis ulang dari nol.
          encoder.reset();
          const base64 = encoder.push(buffer, true);
          await Filesystem.writeFile({
            path,
            data: base64,
            directory: Directory.Data,
            recursive: true,
          });
          loaded = buffer.byteLength;
          firstChunk = false;
        } else {
          if (buffer.byteLength > want) {
            // server mengirim melebihi porsi: buang dan mulai ulang.
            encoder.reset();
            try {
              await Filesystem.deleteFile({ path, directory: Directory.Data });
            } catch { /* abaikan */ }
            throw new Error('Server mengirim melebihi porsi. Tekan "Coba lagi".');
          }
          const base64 = encoder.push(buffer, false);
          if (firstChunk) {
            await Filesystem.writeFile({
              path,
              data: base64,
              directory: Directory.Data,
              recursive: true,
            });
            firstChunk = false;
          } else if (base64) {
            await Filesystem.appendFile({ path, data: base64, directory: Directory.Data });
          }
          loaded += buffer.byteLength;
        }
        onProgress?.({ loaded, total });
        lastError = null;
        break;
      } catch (error) {
        lastError = error;
        if (String(error?.message ?? '').startsWith('Drive menolak') || String(error?.message) === 'dibatalkan') throw error;
        await new Promise((r) => setTimeout(r, 1200 * attempt));
      }
    }
    if (lastError) throw lastError;
  }

  // tulis sisa carry (<3 byte) + verifikasi ukuran storage.
  const tail = encoder.push(new Uint8Array(0), true);
  if (tail) {
    await Filesystem.appendFile({ path, data: tail, directory: Directory.Data });
  }
  const stat = await Filesystem.stat({ path, directory: Directory.Data });
  if (Number(stat.size) !== expectedStoredSize(total)) {
    throw new Error(`Ukuran tidak cocok (${formatMB(stat.size)} vs ${formatMB(total)}). Hapus dan coba lagi.`);
  }

  const state = readState();
  state[remote.fileId] = { version: remote.version, size: total, at: Date.now() };
  writeState(state);
}

// downloadMissing(): unduh semua file unik yang kurang (video lalu gambar) berurutan,
// lalu terapkan URI lokalnya.
export async function downloadMissing(scenarios, { onFile, onProgress } = {}) {
  // cancelled direset oleh startJob (single-flight); jangan reset di sini.
  const jobs = [];
  // job video: unduh lalu isi scenario.video semua segmen pemakai.
  for (const g of uniqueRemotes(scenarios)) {
    if (!(await isFileReady(g.remote))) {
      jobs.push({
        remote: g.remote,
        scenario: g.scenarios[0],
        apply: async (uri) => {
          g.scenarios.forEach((s) => {
            s.video = uri;
          });
        },
      });
    }
  }
  // job gambar: unduh lalu isi overlay.localImage semua pemakai.
  for (const g of collectImageRemotes(scenarios)) {
    if (!(await isFileReady(g.remote))) {
      jobs.push({
        remote: g.remote,
        scenario: g.scenario,
        mime: 'image/jpeg',
        apply: async (uri) => {
          g.overlays.forEach((o) => {
            assignImageUri(o, g.remote, uri);
          });
        },
      });
    }
  }
  for (let i = 0; i < jobs.length; i += 1) {
    if (cancelled) throw new Error('dibatalkan');
    const job = jobs[i];
    onFile?.({ scenario: job.scenario, remote: job.remote, fileIndex: i, fileCount: jobs.length });
    await downloadOne(job.remote, (p) => onProgress?.({ ...p, scenario: job.scenario }));
    // gambar -> data-URL (ramah WebGL); video -> file/blob URL (hemat memori).
    await job.apply(job.mime ? await localImageDataUrl(job.remote) : await localFileUri(job.remote));
  }
  return jobs.length;
}

// downloadUi(): ambil elemen UI layar download tiap run agar tidak basi.
function downloadUi() {
  const get = (id) => document.getElementById(id);
  return {
    title: get('downloadTitle'),
    desc: get('downloadDesc'),
    fileInfo: get('downloadFileInfo'),
    fill: get('downloadFill'),
    percent: get('downloadPercent'),
    status: get('downloadStatus'),
    start: get('downloadStart'),
    cancel: get('downloadCancel'),
    retry: get('downloadRetry'),
    back: get('downloadBack'),
  };
}

// renderProgress(): render bar persen + teks MB; guard total>0 mencegah NaN.
function renderProgress(ui, loaded, total) {
  const pct = total > 0 ? Math.min(100, (loaded / total) * 100) : 0;
  if (ui.fill) ui.fill.style.width = `${pct.toFixed(1)}%`;
  if (ui.percent) ui.percent.textContent = `${pct.toFixed(0)}%`;
  if (ui.status) ui.status.textContent = `${formatMB(loaded)} / ${formatMB(total)}`;
}

// activeJob: job aktif (single-flight); Back = detach, masuk lagi = attach ke job yang sama.
let activeJob = null; // { moduleId, loaded, total, percent, fileLabel }

// isDownloading(): true bila ada job unduhan aktif.
export function isDownloading() {
  return !!activeJob;
}

// getDownloadProgress(): salinan progres job aktif (null bila tidak ada).
export function getDownloadProgress() {
  return activeJob ? { ...activeJob } : null;
}

// emitProgress(): siarkan event 'download-progress' ke UI.
function emitProgress(job) {
  try {
    window.dispatchEvent(new CustomEvent('download-progress', { detail: { ...job } }));
  } catch { /* abaikan */ }
}

// runDownloadFlow(): tampilkan info paket + tombol Mulai (tidak auto-download);
// attach ulang bila job modul ini sudah berjalan.
export async function runDownloadFlow(scenarios, { moduleId = '', onDone, onBack } = {}) {
  const ui = downloadUi();
  if (ui.retry) ui.retry.classList.add('hidden');

  // total ukuran paket untuk label awal.
  let totalBytes = 0;
  let fileCount = 0;
  try {
    for (const g of uniqueRemotes(scenarios)) {
      if (!(await isFileReady(g.remote))) {
        totalBytes += Number(g.remote.size) || 0;
        fileCount += 1;
      }
    }
    for (const g of collectImageRemotes(scenarios)) {
      if (!(await isFileReady(g.remote))) {
        totalBytes += Number(g.remote.size) || 0;
        fileCount += 1;
      }
    }
  } catch { /* label gagal -> tetap tampil tombol */ }

  // job modul ini sudah jalan: attach ulang, jangan start baru.
  if (activeJob && activeJob.moduleId === moduleId) {
    wireAttachedMode(ui, onBack);
    renderProgress(ui, activeJob.loaded, activeJob.total);
    if (ui.fileInfo) ui.fileInfo.textContent = activeJob.fileLabel ?? `File • ${formatMB(totalBytes)}`;
    if (ui.title) ui.title.textContent = 'Melanjutkan unduhan…';
    return;
  }

  // job modul lain jalan: disable Start + info modul yang berjalan.
  if (activeJob && activeJob.moduleId !== moduleId) {
    if (ui.title) ui.title.textContent = 'Ada unduhan berjalan';
    if (ui.status) ui.status.textContent = `Modul lain mengunduh ${activeJob.percent}% — tunggu selesai dulu.`;
    if (ui.start) ui.start.disabled = true;
    if (ui.back) ui.back.onclick = () => onBack?.();
    return;
  }

  if (ui.title) ui.title.textContent = 'Siap mengunduh modul';
  if (ui.fileInfo) ui.fileInfo.textContent = `${fileCount} file • ${formatMB(totalBytes)}`;
  if (ui.status) ui.status.textContent = 'Siap mengunduh.';
  renderProgress(ui, 0, 1);
  if (ui.start) {
    ui.start.classList.remove('hidden');
    ui.start.disabled = false;
    ui.start.onclick = () => startJob(scenarios, { moduleId, onDone, onBack });
  }
  if (ui.cancel) ui.cancel.classList.add('hidden');
  if (ui.back) ui.back.onclick = () => onBack?.();
}

// wireAttachedMode(): pasang kontrol + listener progress saat attach ke job berjalan.
function wireAttachedMode(ui, onBack) {
  if (ui.start) ui.start.classList.add('hidden');
  if (ui.cancel) {
    ui.cancel.classList.remove('hidden');
    ui.cancel.onclick = () => {
      cancelDownloads();
      showToast('Membatalkan unduhan…');
    };
  }
  if (ui.back) {
    ui.back.onclick = () => {
      showToast('Unduhan berjalan di latar belakang');
      onBack?.();
    };
  }
  const onProg = (e) => {
    const job = e.detail;
    if (ui.percent) ui.percent.textContent = `${job.percent}%`;
    if (ui.fill) ui.fill.style.width = `${job.percent}%`;
    if (ui.status) ui.status.textContent = `${formatMB(job.loaded)} / ${formatMB(job.total)}`;
    if (ui.fileInfo && job.fileLabel) ui.fileInfo.textContent = job.fileLabel;
  };
  window.addEventListener('download-progress', onProg, { once: false });
}

// startJob(): jalankan unduhan sambil update UI, lalu tangani selesai/batal/gagal.
async function startJob(scenarios, { moduleId, onDone, onBack }) {
  const ui = downloadUi();
  if (activeJob) return; // guard dobel-klik.
  cancelled = false;
  activeJob = { moduleId, loaded: 0, total: 1, percent: 0, fileLabel: '' };
  if (ui.start) ui.start.classList.add('hidden');
  if (ui.retry) ui.retry.classList.add('hidden');
  if (ui.cancel) {
    ui.cancel.classList.remove('hidden');
    ui.cancel.onclick = () => {
      cancelDownloads();
      showToast('Membatalkan unduhan…');
    };
  }
  if (ui.back) {
    ui.back.onclick = () => {
      showToast('Unduhan berjalan di latar belakang');
      onBack?.();
    };
  }

  try {
    const count = await downloadMissing(scenarios, {
      onFile: ({ remote, fileIndex, fileCount }) => {
        if (!activeJob) return;
        activeJob.fileLabel = `File ${fileIndex + 1}/${fileCount} • ${formatMB(remote.size)}`;
        if (ui.title) ui.title.textContent = `Mengunduh: ${remote.fileName ?? 'file'}`;
        if (ui.fileInfo) ui.fileInfo.textContent = activeJob.fileLabel;
        if (ui.retry) ui.retry.classList.add('hidden');
        emitProgress(activeJob);
      },
      onProgress: ({ loaded, total }) => {
        if (!activeJob) return;
        activeJob.loaded = loaded;
        activeJob.total = total || 1;
        activeJob.percent = Math.round(Math.min(100, (loaded / activeJob.total) * 100));
        renderProgress(ui, loaded, total);
        emitProgress(activeJob);
      },
    });
    activeJob = null;
    if (count === 0) {
      onDone?.();
      return;
    }
    showToast('Unduhan selesai');
    if (ui.status) ui.status.textContent = 'Unduhan selesai. Membuka modul…';
    window.setTimeout(() => onDone?.(), 600);
  } catch (error) {
    activeJob = null;
    if (String(error?.message) === 'dibatalkan') {
      renderProgress(ui, 0, 1);
      if (ui.status) ui.status.textContent = 'Unduhan dibatalkan.';
      runDownloadFlow(scenarios, { moduleId, onDone, onBack });
      return;
    }
    console.warn('Unduhan gagal:', error);
    if (ui.status) ui.status.textContent = `Gagal: ${error?.message ?? error}`;
    if (ui.cancel) ui.cancel.classList.add('hidden');
    if (ui.retry) {
      ui.retry.classList.remove('hidden');
      ui.retry.onclick = () => runDownloadFlow(scenarios, { moduleId, onDone, onBack });
    }
  }
}

export { formatMB };
