<script>
  import { untrack } from 'svelte';
  import { convert, outName, fmtSize } from './image.js';
  import { makeZip } from './zip.js';

  let items = $state([]);
  let format = $state('webp');
  let quality = $state(80);
  let maxW = $state(0);
  let maxH = $state(0);
  let bg = $state('#ffffff');
  let noBg = $state(false);
  let status = $state('');
  let busy = $state(false);
  let dragging = $state(false);
  let token = 0;
  let uid = 0;

  function add(fileList) {
    const files = [...fileList].filter((f) => f.type.startsWith('image/'));
    for (const file of files) items.push({ id: ++uid, file, name: file.name, srcUrl: URL.createObjectURL(file), out: null, key: '', error: '' });
  }
  function onFiles(e) {
    add(e.currentTarget.files);
    e.currentTarget.value = '';
  }
  function onDrop(e) {
    e.preventDefault();
    dragging = false;
    add(e.dataTransfer.files);
  }
  function remove(id) {
    const it = items.find((i) => i.id === id);
    if (it) { URL.revokeObjectURL(it.srcUrl); if (it.out) URL.revokeObjectURL(it.out.url); }
    items = items.filter((i) => i.id !== id);
  }
  function clear() { [...items].forEach((i) => remove(i.id)); }

  async function run(settings, t) {
    await new Promise((r) => setTimeout(r, 150)); // debounce slider
    if (t !== token) return;
    const key = JSON.stringify(settings);
    for (const it of items) {
      if (it.key === key) continue;
      try {
        const r = await convert(it.file, settings);
        if (t !== token) return;
        if (it.out) URL.revokeObjectURL(it.out.url);
        it.out = { ...r, url: URL.createObjectURL(r.blob), name: outName(it.name, r.ext) };
        it.error = '';
      } catch (e) {
        it.out = null;
        it.error = e.message || 'Gagal memproses gambar';
      }
      it.key = key;
    }
  }

  $effect(() => {
    const settings = { format, quality, maxW: Number(maxW) || 0, maxH: Number(maxH) || 0, bg };
    items.length;
    const t = ++token;
    untrack(() => run(settings, t));
  });

  const done = $derived(items.filter((i) => i.out));
  const totalIn = $derived(done.reduce((n, i) => n + i.file.size, 0));
  const totalOut = $derived(done.reduce((n, i) => n + i.out.blob.size, 0));

  function save(url, name) {
    Object.assign(document.createElement('a'), { href: url, download: name }).click();
  }

  // Hasil akhir untuk di-download. Hapus background baru diproses di sini (bukan saat checkbox dicentang).
  async function finalOut(it) {
    if (!noBg) return { blob: it.out.blob, name: it.out.name, ext: it.out.ext };
    const settings = { format, quality, maxW: Number(maxW) || 0, maxH: Number(maxH) || 0, bg, noBg: true };
    const key = JSON.stringify(settings);
    if (it.cutKey !== key) {
      const r = await convert(it.file, settings, (k, cur, total) => {
        if (total && /fetch/.test(k)) status = `Mengunduh model AI… ${Math.round((cur / total) * 100)}%`;
      });
      it.cut = { blob: r.blob, ext: r.ext, name: outName(it.name, r.ext) };
      it.cutKey = key;
    }
    return it.cut;
  }

  async function withBusy(fn) {
    busy = true;
    status = noBg ? 'Menghapus background… (pertama kali mengunduh model AI ±40 MB)' : 'Menyiapkan file…';
    try { await fn(); }
    catch (e) { alert(e.message || 'Gagal memproses gambar'); }
    finally { busy = false; status = ''; }
  }

  const downloadOne = (it) => withBusy(async () => {
    const o = await finalOut(it);
    const url = URL.createObjectURL(o.blob);
    save(url, o.name);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  const downloadAll = () => withBusy(async () => {
    const used = new Set();
    const files = [];
    let n = 0;
    for (const i of done) {
      status = noBg ? `Menghapus background… (${++n}/${done.length})` : status;
      const o = await finalOut(i);
      let name = o.name, k = 1;
      while (used.has(name)) name = outName(o.name, '').replace(/\.$/, '') + `-${++k}.` + o.ext;
      used.add(name);
      files.push({ name, data: new Uint8Array(await o.blob.arrayBuffer()) });
    }
    const url = URL.createObjectURL(new Blob([makeZip(files)], { type: 'application/zip' }));
    save(url, 'gambar.zip');
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  const pct = (a, b) => (a ? Math.round((1 - b / a) * 100) : 0);
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="drop" class:over={dragging} ondragover={(e) => { e.preventDefault(); dragging = true; }} ondragleave={() => (dragging = false)} ondrop={onDrop}>
  <label>
    <input type="file" accept="image/*" multiple hidden onchange={onFiles} />
    Drag & drop gambar di sini, atau <u>pilih file</u>
  </label>
</div>

<div class="opts">
  <label>Format
    <select bind:value={format}>
      <option value="webp">WebP</option>
      <option value="jpeg">JPEG</option>
      <option value="png">PNG</option>
      <option value="original">Sama seperti asli</option>
    </select>
  </label>
  <label>Kualitas: {quality}
    <input type="range" min="1" max="100" bind:value={quality} disabled={format === 'png'} />
  </label>
  <label>Lebar maks (px) <input type="number" min="0" placeholder="asli" bind:value={maxW} /></label>
  <label>Tinggi maks (px) <input type="number" min="0" placeholder="asli" bind:value={maxH} /></label>
  <label>Latar (JPEG) <input type="color" bind:value={bg} /></label>
  <label class="chk"><span><input type="checkbox" bind:checked={noBg} /> Hapus background</span></label>
</div>
{#if noBg}<p class="muted">Background baru dihapus saat kamu menekan Download (preview di bawah masih gambar asli). Hasil transparan, paling baik PNG/WebP; JPEG diberi warna latar.</p>{/if}
{#if format === 'png'}<p class="muted">PNG bersifat lossless, jadi slider kualitas tidak berpengaruh. Kecilkan ukuran lewat lebar/tinggi maks.</p>{/if}

{#if items.length}
  <div class="bar">
    <strong>{items.length} gambar</strong>
    {#if done.length}<span class="muted">{fmtSize(totalIn)} → {fmtSize(totalOut)} ({pct(totalIn, totalOut)}% lebih kecil)</span>{/if}
    <button onclick={downloadAll} disabled={!done.length || busy}>Download semua (.zip)</button>
    <button onclick={clear}>Hapus semua</button>
  </div>

  <div class="list">
    {#each items as it (it.id)}
      <div class="item">
        <img src={it.out?.url ?? it.srcUrl} alt={it.name} />
        <div class="meta">
          <strong class="name">{it.name}</strong>
          {#if it.error}
            <span class="error">{it.error}</span>
          {:else if it.out}
            <span class="muted">{fmtSize(it.file.size)} → <strong>{fmtSize(it.out.blob.size)}</strong>
              ({pct(it.file.size, it.out.blob.size)}% {it.out.blob.size <= it.file.size ? 'lebih kecil' : 'lebih besar'}) · {it.out.w}×{it.out.h}</span>
          {:else}
            <span class="muted">Memproses…</span>
          {/if}
        </div>
        <div class="act">
          <button onclick={() => downloadOne(it)} disabled={!it.out || busy}>Download</button>
          <button onclick={() => remove(it.id)} aria-label="hapus">✕</button>
        </div>
      </div>
    {/each}
  </div>
{/if}

{#if busy}
  <div class="loading" role="status"><span class="spin"></span><span>{status}</span></div>
{/if}

<p class="muted">Gambar diproses di browser Anda dan tidak diunggah ke mana pun.</p>

<style>
  .drop { border: 2px dashed var(--border); border-radius: 8px; padding: 32px; text-align: center; color: var(--muted); }
  .drop.over { border-color: var(--accent); background: var(--surface); }
  .drop label { cursor: pointer; display: block; }
  .opts { display: flex; flex-wrap: wrap; gap: 16px; margin: 16px 0 8px; }
  .opts label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: var(--muted); }
  select, input[type='number'] { font: inherit; color: var(--fg); background: var(--surface); border: 1px solid var(--border); border-radius: 6px; padding: 6px 8px; }
  input[type='number'] { width: 110px; }
  .opts .chk { justify-content: flex-end; }
  .opts .chk span { display: flex; gap: 6px; align-items: center; color: var(--fg); font-size: 14px; }
  .bar { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin: 16px 0 8px; }
  .muted { color: var(--muted); font-size: 13px; }
  .error { color: var(--c-error); font-size: 13px; }
  .list { display: grid; gap: 8px; }
  .item { display: flex; gap: 12px; align-items: center; padding: 8px; border: 1px solid var(--border); border-radius: 8px; }
  .item img { width: 64px; height: 64px; object-fit: cover; border-radius: 4px; background: repeating-conic-gradient(var(--surface) 0 25%, var(--border) 0 50%) 0 0 / 12px 12px; flex: none; }
  .meta { display: flex; flex-direction: column; min-width: 0; flex: 1; }
  .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .act { display: flex; gap: 6px; }
  .loading { position: fixed; inset: 0; display: flex; gap: 12px; align-items: center; justify-content: center; background: color-mix(in srgb, var(--bg) 80%, transparent); z-index: 10; font-weight: 600; }
  .spin { width: 22px; height: 22px; border: 3px solid var(--border); border-top-color: var(--accent); border-radius: 50%; animation: spin 0.8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  button:disabled { opacity: 0.5; cursor: not-allowed; }
</style>
