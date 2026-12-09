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
        if (settings.noBg) status = 'Menghapus latar… (pertama kali mengunduh model AI ±40 MB)';
        const r = await convert(it.file, settings, (key, cur, total) => {
          if (settings.noBg && total && /fetch/.test(key)) status = `Mengunduh model AI… ${Math.round((cur / total) * 100)}%`;
        });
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
    status = '';
  }

  $effect(() => {
    const settings = { format, quality, maxW: Number(maxW) || 0, maxH: Number(maxH) || 0, bg, noBg };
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

  async function downloadAll() {
    const used = new Set();
    const files = [];
    for (const i of done) {
      let name = i.out.name, n = 1;
      while (used.has(name)) name = outName(i.out.name, '').replace(/\.$/, '') + `-${++n}.` + i.out.ext;
      used.add(name);
      files.push({ name, data: new Uint8Array(await i.out.blob.arrayBuffer()) });
    }
    const url = URL.createObjectURL(new Blob([makeZip(files)], { type: 'application/zip' }));
    save(url, 'gambar.zip');
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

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
{#if noBg}<p class="muted">Hasil transparan, paling baik disimpan sebagai PNG/WebP (JPEG akan diberi warna latar di atas). {status}</p>{/if}
{#if format === 'png'}<p class="muted">PNG bersifat lossless, jadi slider kualitas tidak berpengaruh. Kecilkan ukuran lewat lebar/tinggi maks.</p>{/if}

{#if items.length}
  <div class="bar">
    <strong>{items.length} gambar</strong>
    {#if done.length}<span class="muted">{fmtSize(totalIn)} → {fmtSize(totalOut)} ({pct(totalIn, totalOut)}% lebih kecil)</span>{/if}
    <button onclick={downloadAll} disabled={!done.length}>Download semua (.zip)</button>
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
          <button onclick={() => save(it.out.url, it.out.name)} disabled={!it.out}>Download</button>
          <button onclick={() => remove(it.id)} aria-label="hapus">✕</button>
        </div>
      </div>
    {/each}
  </div>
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
  button:disabled { opacity: 0.5; cursor: not-allowed; }
</style>
