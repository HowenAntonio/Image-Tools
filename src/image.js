const TYPES = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const EXT = { jpeg: 'jpg', png: 'png', webp: 'webp' };

export function formatOf(file) {
  if (file.type === 'image/jpeg') return 'jpeg';
  if (file.type === 'image/webp') return 'webp';
  return 'png';
}

export async function convert(file, { format, quality, maxW, maxH, bg }) {
  const fmt = format === 'original' ? formatOf(file) : format;
  const bmp = await createImageBitmap(file);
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
