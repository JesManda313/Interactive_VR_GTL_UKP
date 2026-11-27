// scene-builders.js: pembangun string HTML A-Frame untuk mobile-player & vr-player.
import { safeText } from './utils.js';

// isFlatVideo(): true bila video flat (layar datar, bukan videosphere); tanpa projection = 360.
// Duplikasi isFlatScenario() disengaja agar modul ini tidak mengimpor controller skenario.
export function isFlatVideo(scenario) {
  if (!scenario) return false;
  const projection = String(scenario.projection ?? scenario.videoType ?? '').toLowerCase();
  return projection === 'flat' || projection === '2d' || projection === 'rectilinear';
}

// stripItalicMarkers(): buang penanda *miring* karena <a-text> tidak mendukung italic per kata.
export function stripItalicMarkers(value) {
  return String(value ?? '').replace(/\*([^*\n]+)\*/g, '$1');
}

// hasItalicMarkers(): true bila teks memuat penanda *...* (dipakai data-has-italic).
export function hasItalicMarkers(value) {
  return /\*[^*\n]+\*/.test(String(value ?? ''));
}

// buildOptionsHtml(): bangun tombol jawaban kuis dengan posisi/ukuran terhitung per varian.
export function buildOptionsHtml(options = [], variant = 'mobile') {
  const isVr = variant === 'vr';
  const count = options.length || 1;

  // VR: posisi final dihitung ulang fitVrQuizLayout() setelah font A-Frame siap.
  const vrTextWidth = 1.95;
  const vrWrapCount = 28;
  const vrProvisionalWidth = 2.1;
  const vrProvisionalHeight = 0.62;
  const vrGapX = 0.12;

  // Mobile: layout satu baris.
  const availableWidth = isVr ? 2.2 : 4.2;
  const gapX = isVr ? 0.08 : 0.15;

  const optionWidth = (availableWidth - gapX * (count - 1)) / count;
  const optionHeight = isVr ? vrProvisionalHeight : 1.05;

  const totalRowWidth = optionWidth * count + gapX * (count - 1);
  // startX: titik kiri agar baris opsi terpusat.
  const startX = -totalRowWidth / 2 + optionWidth / 2;

  const y = -0.5;
  const textScale = '0.9 0.9 0.9';
  const wrapCount = isVr ? vrWrapCount : 20;

  return options
    .map((option, index) => {
      // Posisi VR sementara; auto-fit setelah font siap.
      const x = isVr
        ? (index - (count - 1) / 2) * (vrProvisionalWidth + vrGapX)
        : startX + index * (optionWidth + gapX);
      const optionY = y;

      return `
        <a-entity
          class="quiz-option clickable"
          data-option-index="${index}"
          data-next="${safeText(option.next ?? '')}"
          data-consequence="${safeText(option.consequence ?? '')}"
          data-correct="${option.correct ? 'true' : 'false'}"
          position="${x.toFixed(3)} ${optionY.toFixed(3)} 0.04"
        >
          <a-plane
            class="option-bg clickable"
            width="${isVr ? vrProvisionalWidth : optionWidth.toFixed(3)}"
            height="${optionHeight}"
            color="#6f9fbd"
            opacity="0.96"
            material="shader: flat"
          ></a-plane>

          <a-text
            class="quiz-option-text clickable"
            value="${safeText(option.label)}. ${safeText(option.text)}"
            align="center"
            width="${isVr ? vrTextWidth : (optionWidth + 0.15).toFixed(3)}"
            color="#ffffff"
            scale="${textScale}"
            position="0 0 0.03"
            wrap-count="${wrapCount}"
          ></a-text>
        </a-entity>
      `;
    })
    .join('');
}

// buildQuizPanelHtml(): rakit panel kuis (judul, pertanyaan, opsi, feedback); string kosong bila tanpa pertanyaan.
export function buildQuizPanelHtml(scenario, variant = 'mobile', quizZ = '-3.1') {
  if (!scenario.question || !Array.isArray(scenario.options)) {
    return '';
  }

  const panelWidth = variant === 'vr' ? '2.5' : '4.7';
  const panelHeight = variant === 'vr' ? '2.35' : '3.05';
  const questionWidth = variant === 'vr' ? '1.95' : '3.4';
  const questionY = variant === 'vr' ? '0.62' : '0.8';
  const options = buildOptionsHtml(scenario.options, variant);

  return `
    <a-entity
      class="quiz-panel${variant === 'vr' ? ' quiz-panel-vr' : ''}"
      data-base-width="${panelWidth}"
      data-base-height="${panelHeight}"
      visible="false"
      // posisi kuis: y=3 di atas mata 1.6; VR-flat dimajukan agar di depan layar bioskop
      position="0 3 ${quizZ}"
    >
      <a-plane
        class="quiz-panel-bg"
        width="${panelWidth}"
        height="${panelHeight}"
        color="#f7fbfe"
        opacity="0.97"
        material="shader: flat"
      ></a-plane>

      <a-plane
        class="quiz-panel-accent"
        width="${panelWidth}"
        height="0.08"
        color="#78b7dc"
        position="0 ${variant === 'vr' ? '1.09' : '1.47'} 0"
        material="shader: flat"
      ></a-plane>

      <a-text
        class="quiz-panel-title"
        value="DECISION POINT"
        align="center"
        width="${variant === 'vr' ? '1.5' : '2.2'}"
        color="#4d89ae"
        position="0 ${variant === 'vr' ? '1.2' : '1.62'} 0.04"
        wrap-count="20"
      ></a-text>

      <a-text
        class="quiz-question-text"
        value="${safeText(scenario.question)}"
        align="center"
        width="${questionWidth}"
        color="#183247"
        position="0 ${questionY} 0.03"
        wrap-count="28"
      ></a-text>

      ${options}

      <a-text
        class="feedback-text"
        value="Arahkan cursor ke jawaban."
        align="center"
        width="${questionWidth}"
        color="#4d89ae"
        position="0 -1.25 0.03"
        scale="${variant === 'vr' ? '0.5 0.5 0.5' : '0.5 0.5 0.5'}"
        wrap-count="24"
      ></a-text>
    </a-entity>
  `;
}

// customOverlayZone(): posisi bebas pos3d [x, y, z] untuk video 360; flat mengabaikan + warn.
// Batas aman depan kamera: x -3..3, y 0..6, z -5..-2.
function customOverlayZone(overlay) {
  const p = overlay?.pos3d;
  if (p == null) return null;
  const id = overlay?.id ?? '?';
  if (!Array.isArray(p) || p.length !== 3 || !p.every((v) => Number.isFinite(Number(v)))) {
    console.warn(`[overlay] ${id}: pos3d tidak valid (butuh [x, y, z] angka), dipakai preset pos.`);
    return null;
  }
  const [x, y, z] = p.map(Number);
  if (x < -3 || x > 3 || y < 0 || y > 6 || z < -5 || z > -2) {
    console.warn(`[overlay] ${id}: pos3d [${x}, ${y}, ${z}] di luar batas aman (x -3..3, y 0..6, z -5..-2).`);
  }
  return { position: `${x} ${y} ${z}`, width: 2.3, custom: true };
}

// timedOverlayZone(): pilih preset posisi overlay (atas/bawah) sesuai tipe video flat vs 360.
function timedOverlayZone(overlay, { isFlat = false, isVr = false } = {}) {
  if (!isFlat) {
    const custom = customOverlayZone(overlay);
    if (custom) return custom;
  } else if (overlay?.pos3d != null || overlay?.textX != null || overlay?.textY != null || overlay?.rot != null) {
    console.warn(`[overlay] ${overlay?.id ?? '?'}: pos3d/textX/textY/rot hanya berlaku di video 360, diabaikan di mode flat.`);
  }
  const atas = overlay?.pos === 'atas';
  if (isFlat) {
    return atas
      ? { position: '0 4.45 -2.55', width: 2.1 }// pos atas
      : { position: '0 1.25 -2.55', width: 2.1 };// pos bawah bioskop
  }
  return atas
    ? { position: '0 5.2 -3', width: 2.3 }// pos atas
    : { position: '0 0.8 -3', width: 2.3 }; // pos bawah
}

// listOverlayImages(): seragamkan daftar gambar overlay (format images[] baru atau satu image lama).
export function listOverlayImages(overlay) {
  if (Array.isArray(overlay?.images) && overlay.images.length) {
    return overlay.images.map((im) => ({
      src: im?.localImage || im?.image || '',
      remote: im?.imageRemote ?? null,
      x: im?.x ?? null,
      y: im?.y ?? null,
      w: im?.w ?? null,
    }));
  }
  const legacySrc = overlay?.localImage || overlay?.image || '';
  const legacyRemote = overlay?.imageRemote ?? null;
  if (legacySrc || legacyRemote?.fileId) {
    return [{ src: legacySrc, remote: legacyRemote, x: null, y: null, w: null }];
  }
  return [];
}

// clampOverlayImg(): clamp angka ke rentang aman + warn bila nilai eksplisit di luar batas.
function clampOverlayImg(v, lo, hi, fb, label) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fb;
  if (n < lo || n > hi) {
    console.warn(`[overlay] ${label} di luar batas [${lo}, ${hi}], dipakai ${Math.min(hi, Math.max(lo, n))}.`);
    return Math.min(hi, Math.max(lo, n));
  }
  return n;
}

// buildTimedOverlaysHtml(): bangun overlay terjadwal (teks/gambar) untuk scene 3D 360/VR; mobile-flat pakai kartu DOM.
// Field khusus 360: pos3d, textX/textY, rot (derajat); diabaikan di flat.
export function buildTimedOverlaysHtml(scenario, { isVr = false, isFlat = false } = {}) {
  const list = Array.isArray(scenario?.overlays) ? scenario.overlays : [];
  if (!list.length) return '';

  return list
    .map((overlay, index) => {
      const id = safeText(overlay.id ?? `t${index}`);
      const start = Number(overlay.start ?? 0);
      const end = overlay.end == null ? '' : Number(overlay.end);
      const zone = timedOverlayZone(overlay, { isFlat, isVr });
      const only360 = !isFlat;
      // Skala hanya di <a-text> agar kotak/gambar tidak ikut membesar (judul 2, lainnya 3).
      const tsNum = overlay.size === 'judul' ? 2 : 3;
      const textScale = `${tsNum} ${tsNum} ${tsNum}`;
      const textWidth = (zone.width - 0.3).toFixed(2);
      const PAD_H = 0.03;
      const PAD_V = 0.12;

      // Estimasi blok teks (lebar/tinggi lokal) agar backing pas membungkus isi + padding;
      // \n manual di-wrap per 40 karakter seperti wrap-count pada <a-text>.
      const estimateBlock = (text) => {
        const segs = stripItalicMarkers(text).split('\n');
        const maxLen = segs.reduce((a, s) => Math.max(a, s.length), 0);
        const lines = segs.reduce((a, s) => a + Math.max(1, Math.ceil(s.length / 40)), 0);
        const cell = (zone.width - 0.3) / 40;
        return {
          localW: Math.min(maxLen, 40) * cell,
          localH: lines * cell * 1.25,
        };
      };

      // Daftar gambar (multi + koordinat manual, atau model lama tunggal).
      const rawImgs = listOverlayImages(overlay);
      const overlayItalic = hasItalicMarkers(overlay.kind === 'image' ? (overlay.caption ?? '') : (overlay.text ?? ''));
      const cleanCaption = stripItalicMarkers(overlay.caption ?? '');
      const cleanText = stripItalicMarkers(overlay.text ?? '');
      const nImg = rawImgs.length;
      rawImgs.forEach((im, i) => {
        const wDef = nImg === 1
          ? (overlay.kind === 'image' ? Math.min(zone.width, 1.8) : Math.min(zone.width, 1.2))
          : Math.min(1.1, zone.width / 2 - 0.1);
        im.w = im.w == null ? wDef : clampOverlayImg(im.w, 10, 10, wDef, `${overlay.id}[${i}].w`);
        im.h = im.w * 9 / 16;
        if (im.x == null) {
          im.x = nImg === 1 ? 0 : (i - (nImg - 1) / 2) * (im.w + 0.16);
        } else {
          im.x = clampOverlayImg(im.x, -10, 10, 0, `${overlay.id}[${i}].x`);
        }
      });

      // Blok teks utama (caption untuk kind image, text untuk lainnya).
      const bodyRaw = overlay.kind === 'image' ? (overlay.caption ?? '') : (overlay.text ?? '');
      const block = estimateBlock(bodyRaw);
      const hasBody = stripItalicMarkers(bodyRaw).length > 0;
      const textH = hasBody ? block.localH * tsNum : 0;
      const textW = hasBody ? Math.min(block.localW * tsNum, zone.width * tsNum) : 0;

      // Baris gambar tanpa y eksplisit ditumpuk di atas teks; yang berkoordinat tetap.
      const GAP = 0.15;
      const autoRow = rawImgs.filter((im) => im.y == null);
      const rowH = autoRow.length ? Math.max(...autoRow.map((im) => im.h)) : 0;
      const totalH = rowH + (autoRow.length && hasBody ? GAP : 0) + textH;
      const rowY = totalH / 2 - rowH / 2;
      const textY = -totalH / 2 + textH / 2;
      // Offset teks manual (lokal entity, meter) untuk 360; null = otomatis.
      let textX = 0;
      let finalTextY = textY;
      if (only360 && overlay?.textX != null) {
        textX = clampOverlayImg(overlay.textX, -2, 2, 0, `${overlay.id}.textX`);
      }
      if (only360 && overlay?.textY != null) {
        finalTextY = clampOverlayImg(overlay.textY, -2, 2, textY, `${overlay.id}.textY`);
      }
      // Putaran teks manual (derajat, [x, y, z]) untuk 360; null = tegak, Y negatif = kiri menjauh.
      const fmtDeg = (v) => String(Math.round(Number(v) * 100) / 100);
      let rotX = 0, rotY = 0, rotZ = 0;
      if (only360 && overlay?.rot != null) {
        const r = overlay.rot;
        if (!Array.isArray(r) || r.length !== 3 || !r.every((v) => Number.isFinite(Number(v)))) {
          console.warn(`[overlay] ${overlay.id ?? '?'}: rot tidak valid (butuh [x, y, z] derajat), dipakai [0, 0, 0].`);
        } else {
          [rotX, rotY, rotZ] = r.map(Number);
          if ([rotX, rotY, rotZ].some((v) => Math.abs(v) > 60)) {
            console.warn(`[overlay] ${overlay.id ?? '?'}: rot [${rotX}, ${rotY}, ${rotZ}] curam (>60°), keterbacaan menurun.`);
          }
        }
      }
      const rotAttr = `${fmtDeg(rotX)} ${fmtDeg(rotY)} ${fmtDeg(rotZ)}`;
      autoRow.forEach((im) => { im.y = rowY; });
      rawImgs.forEach((im, i) => {
        if (im.y == null) im.y = rowY;
        else im.y = clampOverlayImg(im.y, -10, 10, rowY, `${overlay.id}[${i}].y`);
      });

      // Backing: satu kotak per elemen bila ada gambar, atau satu kotak union untuk teks saja.
      // <a-plane> gelap semi-transparan agar teks/gambar terbaca di atas video terang.
      const splitBox = rawImgs.some((im) => im.src);
      const boxPlane = (w, h, x, y, rot = '0 0 0') => `
          <a-plane
            width="${w.toFixed(3)}"
            height="${h.toFixed(3)}"
            position="${x.toFixed(3)} ${y.toFixed(3)} 0"
            rotation="${rot}"
            color="#0a1016"
            opacity="0.55"
            material="shader: flat"
          ></a-plane>
      `;
      let backingPlanes = '';
      if (!splitBox) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const im of rawImgs) {
          minX = Math.min(minX, im.x - im.w / 2); maxX = Math.max(maxX, im.x + im.w / 2);
          minY = Math.min(minY, im.y - im.h / 2); maxY = Math.max(maxY, im.y + im.h / 2);
        }
        if (hasBody) {
          minX = Math.min(minX, textX - textW / 2); maxX = Math.max(maxX, textX + textW / 2);
          minY = Math.min(minY, finalTextY - textH / 2); maxY = Math.max(maxY, finalTextY + textH / 2);
        }
        let backingW, backingH, backingX, backingY;
        if (!rawImgs.length && !hasBody) {
          backingW = zone.width; backingH = 0.7; backingX = 0; backingY = 0;
        } else {
          backingW = (maxX - minX) + PAD_H * 2;
          backingH = (maxY - minY) + PAD_V * 2;
          backingX = (minX + maxX) / 2;
          backingY = (minY + maxY) / 2;
        }
        backingPlanes = boxPlane(backingW, backingH, backingX, backingY, rotAttr);
      }

      let inner = '';
      rawImgs.forEach((im, i) => {
        if (!im.src) {
          const fid = im?.remote?.fileId ?? overlay?.imageRemote?.fileId ?? '?';
          console.warn(`[overlay] ${overlay.id ?? '?'}[${i}] (fileId ${fid}): gambar dilewati (belum diunduh?), unduh ulang modul.`);
          return;
        }
        if (splitBox) backingPlanes += boxPlane(im.w + PAD_H * 2, im.h + PAD_V * 2, im.x, im.y);
        inner += `
          <a-image
            src="${safeText(im.src)}"
            width="${im.w.toFixed(2)}"
            height="${im.h.toFixed(3)}"
            position="${im.x.toFixed(3)} ${im.y.toFixed(3)} 0.02"
            material="shader: flat"
          ></a-image>
        `;
      });
      if (hasBody) {
        if (splitBox) backingPlanes += boxPlane(textW + PAD_H * 2, textH + PAD_V * 2, textX, finalTextY, rotAttr);
        inner += `
          <a-text
            value="${safeText(overlay.kind === 'image' ? cleanCaption : cleanText)}"
            align="center"
            width="${textWidth}"
            color="#ffffff"
            position="${textX.toFixed(3)} ${finalTextY.toFixed(3)} 0.02"
            rotation="${rotAttr}"
            scale="${textScale}"
            wrap-count="40"
          ></a-text>
        `;
      }

      return `
        <a-entity
          class="timed-overlay"
          data-overlay-id="${id}"
          data-start="${start}"
          data-end="${end}"
          data-has-italic="${overlayItalic ? 'true' : 'false'}"
          visible="false"
          position="${zone.position}"
        >
          ${backingPlanes}
          ${inner}
        </a-entity>
      `;
    })
    .join('');
}

// buildWorldBackButtonHtml(): tombol "← Kembali" 3D yang menghadap pengguna di dunia VR/mobile.
export function buildWorldBackButtonHtml(variant = 'mobile') {
  const isVr = variant === 'vr';
  const width = isVr ? '1.6' : '1';
  const height = isVr ? '0.6' : '0.38';
  const accentY = isVr ? '0.2625' : '0.16';
  const accentHeight = isVr ? '0.075' : '0.05';
  const textWidth = isVr ? '1.9' : '1.65';
  const textScale = isVr ? '1.15 1.15 1.15' : '1 1 1';
  const position = isVr ? '-4.2 3.95 -3.2' : '-5 4 -3.2';

  return `
    <a-entity
      class="world-back-button clickable"
      position="${position}"
      rotation="0 30 0"
    >
      <a-plane
        class="world-back-button-bg clickable"
        width="${width}"
        height="${height}"
        color="#f7fbfe"
        opacity="0.97"
        material="shader: flat; side: double"
      ></a-plane>
      <a-plane
        class="clickable"
        width="${width}"
        height="${accentHeight}"
        color="#78b7dc"
        position="0 ${accentY} 0.04"
        material="shader: flat; side: double"
      ></a-plane>
      <a-text
        class="clickable"
        value="← Kembali"
        align="center"
        width="${textWidth}"
        color="#183247"
        position="0 0 0.03"
        scale="${textScale}"
        wrap-count="12"
      ></a-text>
    </a-entity>
  `;
}

// buildVrStartGateHtml(): panel jeda di depan kamera VR; semua elemen clickable agar mudah ditatap.
export function buildVrStartGateHtml() {
  return `
    <a-entity
      class="vr-start-gate"
      visible="true"
      position="0 1.9 -2.2"
    >
      <a-plane
        class="clickable"
        width="1.7"
        height="1.15"
        color="#0b1520"
        opacity="0.94"
        material="shader: flat"
      ></a-plane>
      <a-plane
        class="clickable"
        width="1.7"
        height="0.08"
        color="#facc15"
        position="0 0.53 0.02"
        material="shader: flat"
      ></a-plane>
      <a-text
        class="clickable"
        value="SIAP MEMUTAR?"
        align="center"
        width="1.5"
        color="#facc15"
        position="0 0.32 0.02"
        wrap-count="20"
      ></a-text>
      <a-text
        class="clickable"
        value="Pasang HP ke kacamata VR, lalu arahkan pandangan ke START dan tekan tombol confirmation."
        align="center"
        width="1.5"
        color="#ffffff"
        position="0 0.02 0.02"
        wrap-count="28"
      ></a-text>
      <a-plane
        class="clickable"
        width="0.9"
        height="0.34"
        color="#16a34a"
        opacity="0.97"
        position="0 -0.36 0.02"
        material="shader: flat"
      ></a-plane>
      <a-text
        class="clickable"
        value="START"
        align="center"
        width="1.2"
        color="#ffffff"
        position="0 -0.36 0.04"
        wrap-count="12"
      ></a-text>
    </a-entity>
  `;
}

// buildCalibrationSceneHtml(): scene kalibrasi mata kiri/kanan (target silang, panel instruksi, kamera, tombol kembali).
export function buildCalibrationSceneHtml({ eye = 'left' } = {}) {
  const sceneId = `calibration-${eye}-scene`;
  const worldBackButtonHtml = buildWorldBackButtonHtml('vr');

  return `
    <a-scene
      id="${sceneId}"
      embedded
      loading-screen="enabled: false"
      renderer="antialias: false; colorManagement: false; precision: mediump; powerPreference: high-performance"
      vr-mode-ui="enabled: false"
      background="color: #050b12"
    >
      <a-sky color="#040b12"></a-sky>
      <a-light type="ambient" color="#dfeaff" intensity="0.9"></a-light>
      <a-light type="directional" color="#dfeaff" intensity="0.8" position="0 3 2"></a-light>

      <a-entity position="0 1.6 0">
        <a-camera
          look-controls="touchEnabled: false; mouseEnabled: false; magicWindowTrackingEnabled: true"
          wasd-controls-enabled="false"
        >
          <a-cursor
            class="gaze-cursor"
            raycaster="objects: .clickable"
            fuse="false"
            geometry="primitive: ring; radiusInner: 0.012; radiusOuter: 0.022"
            material="color: #facc15; shader: flat"
            position="0 0 -1"
          ></a-cursor>
        </a-camera>
      </a-entity>

      <a-entity position="0 2.2 2.5" rotation="0 180 0">
        <a-plane
          width="2.4"
          height="0.7"
          color="#0b1520"
          opacity="0.92"
          material="shader: flat"
        ></a-plane>
        <a-text
          value="Putar badan untuk melihat guide."
          align="center"
          width="2.0"
          color="#ffffff"
          position="0 0 0.02"
          wrap-count="30"
        ></a-text>
      </a-entity>

      <a-entity position="0 1.6 -3">
        <a-ring
          radius="0.3"
          color="#facc15"
          opacity="0.9"
          material="shader: flat; side: double"
          position="0 0 0"
        ></a-ring>
        <a-plane
          width="0.03"
          height="0.44"
          color="#facc15"
          opacity="0.9"
          material="shader: flat"
          position="0 0 0.02"
        ></a-plane>
        <a-plane
          width="0.44"
          height="0.03"
          color="#facc15"
          opacity="0.9"
          material="shader: flat"
          position="0 0 0.02"
        ></a-plane>
      </a-entity>

      <a-entity position="0 2.2 -2.5">
        <a-plane
          width="2.4"
          height="2.2"
          color="#0b1520"
          opacity="0.92"
          material="shader: flat"
        ></a-plane>
        <a-text
          value="KALIBRASI"
          align="center"
          width="1.8"
          color="#facc15"
          position="0 0.92 0.02"
          wrap-count="20"
        ></a-text>
        <a-text
          value="Tombol B : atur panel kiri."
          align="center"
          width="2.0"
          color="#ffffff"
          position="0 0.66 0.02"
          wrap-count="30"
        ></a-text>
        <a-text
          value="Tombol Y : atur panel kanan."
          align="center"
          width="2.0"
          color="#ffffff"
          position="0 0.40 0.02"
          wrap-count="30"
        ></a-text>
        <a-text
          value="Joystick : geser panel aktif ke kiri / kanan."
          align="center"
          width="2.0"
          color="#ffffff"
          position="0 0.14 0.02"
          wrap-count="30"
        ></a-text>
        <a-text
          value="Tombol X : naikkan volume HP. Tombol A : turunkan volume HP."
          align="center"
          width="2.0"
          color="#ffffff"
          position="0 -0.14 0.02"
          wrap-count="30"
        ></a-text>
        <a-text
          value="Arahkan kursor ke tombol, lalu tekan tombol konfirmasi pada remote untuk memilih."
          align="center"
          width="2.0"
          color="#ffffff"
          position="0 -0.44 0.02"
          wrap-count="30"
        ></a-text>
        <a-text
          value="Atur sampai terlihat tidak double."
          align="center"
          width="2.0"
          color="#9fb3c8"
          position="0 -0.74 0.02"
          wrap-count="30"
        ></a-text>
      </a-entity>

      <a-entity position="2.3 2.0 -2.5" rotation="0 -30 0">
        <a-plane
          width="2.2"
          height="2.15"
          color="#0b1520"
          opacity="0.92"
          material="shader: flat"
        ></a-plane>
        <a-image
          src="/content/assets/gambar-remote.jpeg"
          width="2.0"
          height="1.93"
          position="0 0 0.02"
          material="shader: flat"
        ></a-image>
      </a-entity>

      ${worldBackButtonHtml}
    </a-scene>
  `;
}

// buildSceneHtml(): rakit satu <a-scene> utuh (aset video, tampilan utama videosphere 360 / bioskop flat,
// kamera + cursor, overlay, kuis, tombol kembali). Perbedaan flat vs 360 ditangani isFlatVideo().
export function buildSceneHtml({ mode, eye = 'main', scenario }) {
  const isVr = mode === 'vr';

  // VR: satu shared video; mobile: video sendiri di dalam scene.
  const videoId = isVr ? 'sharedVrVideo' : `${mode}-video`;
  const sceneId = `${mode}-${eye}-scene`;

  // Posisi kuis: VR-flat dimajukan (-2.45, depan layar bioskop z=-2.6); standar -3.1.
  const quizHtml = buildQuizPanelHtml(
    scenario,
    isVr ? 'vr' : 'mobile',
    isVr && isFlatVideo(scenario) ? '-2.45' : '-3.1',
  );
  const worldBackButtonHtml = buildWorldBackButtonHtml(isVr ? 'vr' : 'mobile');
  // Gerbang START khusus VR (mobile tidak pakai).
  const vrStartGateHtml = isVr ? buildVrStartGateHtml() : '';

  const cameraControls = isVr
    ? 'look-controls="touchEnabled: false; mouseEnabled: false; magicWindowTrackingEnabled: true"'
    : 'look-controls="touchEnabled: true; mouseEnabled: true; magicWindowTrackingEnabled: true"';

  const cursor = isVr
    ? `
      <a-cursor
        class="gaze-cursor"
        raycaster="objects: .clickable"
        fuse="false"
        geometry="primitive: ring; radiusInner: 0.012; radiusOuter: 0.022"
        material="color: #facc15; shader: flat"
        position="0 0 -1"
      ></a-cursor>
    `
    : `
      <a-cursor
        class="tap-cursor"
        raycaster="objects: .clickable"
        fuse="false"
        geometry="primitive: ring; radiusInner: 0.01; radiusOuter: 0.016"
        material="color: #38bdf8; shader: flat"
        position="0 0 -1"
      ></a-cursor>
    `;

  const videoAssetHtml = isVr
    ? ''
    : `
      <a-assets>
        <video
          id="${videoId}"
          class="scenario-video"
          crossorigin="anonymous"
          playsinline
          webkit-playsinline
          preload="metadata"
          src="${safeText(scenario.video)}"
        ></video>
      </a-assets>
    `;

  // VR+flat = bioskop <a-video> datar 16:9; VR+360 = <a-videosphere> melingkupi kamera.
  const isFlat = isFlatVideo(scenario);

  const cinemaScreenHtml = `
    <a-sky color="#020304"></a-sky>
    <a-light type="ambient" color="#39424e" intensity="0.7"></a-light>

    <!-- bingkai layar -->
    <a-plane
      width="4"
      height="2.5"
      color="#101418"
      position="0 2.8 -2.63"
      material="shader: flat"
    ></a-plane>
    <!-- layar video 16:9 -->
    <a-video
      src="#${videoId}"
      width="4.0"
      height="2.25"
      position="0 2.8 -2.6"
      material="shader: flat"
    ></a-video>
    <!-- garis aksen bawah layar -->
    <a-plane
      width="4.3"
      height="0.045"
      color="#78b7dc"
      position="0 0.7 -2.62"
      material="shader: flat"
    ></a-plane>
    <!-- cahaya redup kiri-kanan ala lorong bioskop -->
    <a-plane
      width="0.06"
      height="1.4"
      color="#1d3a4d"
      position="-2.6 1.4 -2.2"
      rotation="0 28 0"
      material="shader: flat"
    ></a-plane>
    <a-plane
      width="0.06"
      height="1.4"
      color="#1d3a4d"
      position="2.6 1.4 -2.2"
      rotation="0 -28 0"
      material="shader: flat"
    ></a-plane>
  `;

  const sphereViewHtml = `
    <a-videosphere
      src="#${videoId}"
      rotation="0 -90 0"
      segments-width="32"
      segments-height="16"
    ></a-videosphere>
  `;

  const mainSceneViewHtml = isVr && isFlat ? cinemaScreenHtml : sphereViewHtml;

  // Overlay 3D: semua mode VR + mobile-360; mobile-flat pakai kartu DOM (tidak dibangun di sini).
  const timedOverlaysHtml = !isVr && isFlat
    ? ''
    : buildTimedOverlaysHtml(scenario, { isVr, isFlat });

  return `
    <a-scene
      id="${sceneId}"
      embedded
      loading-screen="enabled: false"
      renderer="antialias: false; colorManagement: false; precision: mediump; powerPreference: high-performance"
      vr-mode-ui="enabled: false"
      background="color: #000000"
    >
      ${videoAssetHtml}

      ${mainSceneViewHtml}

      <a-entity position="0 1.6 0">
        <a-camera ${cameraControls} wasd-controls-enabled="false"${isVr ? ' fov="65"' : ''}>
          ${cursor}
        </a-camera>
      </a-entity>

      ${worldBackButtonHtml}
      ${vrStartGateHtml}
      ${timedOverlaysHtml}
      ${quizHtml}
    </a-scene>
  `;
}
