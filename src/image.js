const TYPES = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const EXT = { jpeg: 'jpg', png: 'png', webp: 'webp' };

export function formatOf(file) {
  if (file.type === 'image/jpeg') return 'jpeg';
  if (file.type === 'image/webp') return 'webp';
  return 'png';
}

// Hapus latar dengan model AI (ONNX) yang berjalan di browser. Library & model dimuat
// saat pertama kali dipakai saja, hasilnya di-cache per file agar ganti format/ukuran tidak mengulang.
const cutouts = new WeakMap();
export function removeBg(file, onProgress) {
  let p = cutouts.get(file);
  if (!p) {
    p = import('@imgly/background-removal')
      .then((m) => m.removeBackground(file, { model: 'isnet_quint8', output: { format: 'image/png' }, progress: onProgress }))
      .catch((e) => { cutouts.delete(file); throw e; });
    cutouts.set(file, p);
  }
  return p;
}

export async function convert(file, { format, quality, maxW, maxH, bg, noBg }, onProgress) {
  let fmt = format === 'original' ? formatOf(file) : format;
  let src = file;
  if (noBg) {
    src = await removeBg(file, onProgress);
    if (format === 'original') fmt = 'png'; // hasil transparan, JPEG akan kehilangan transparansinya
  }
  const bmp = await createImageBitmap(src);
  let w = bmp.width, h = bmp.height;
  const scale = Math.min(1, maxW > 0 ? maxW / w : 1, maxH > 0 ? maxH / h : 1);
  w = Math.max(1, Math.round(w * scale));
  h = Math.max(1, Math.round(h * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (fmt === 'jpeg') { // JPEG tidak mendukung transparansi
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();

  const blob = await new Promise((res) => canvas.toBlob(res, TYPES[fmt], quality / 100));
  if (!blob) throw new Error('Browser tidak bisa menghasilkan format ini');
  return { blob, w, h, ext: EXT[fmt], fmt };
}

export function outName(name, ext) {
  return name.replace(/\.[^.]+$/, '') + '.' + ext;
}

export function fmtSize(n) {
  return n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(2)} MB`;
}
