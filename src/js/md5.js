// md5.js: jembatan ke plugin native Md5 (hashing file streaming di Android).
// Web tidak punya plugin ini; pemanggil melewati verifikasi di platform web.
import { Capacitor, registerPlugin } from '@capacitor/core';

const Md5 = registerPlugin('Md5');

// md5OfPath(): MD5 hex (lowercase) dari file di Directory.Data, atau null di web.
// path relatif, mis. downloads/v1/<fileId>.mp4.
export async function md5OfPath(path) {
  if (!Capacitor.isNativePlatform()) return null;
  const { value } = await Md5.hash({ path });
  if (!value) throw new Error('Plugin Md5 tidak mengembalikan hash.');
  return String(value).toLowerCase().trim();
}
