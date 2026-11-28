(() => {
  'use strict';
  const DB_NAME = 'nubebox-local-v1';
  const STORE = 'files';
  const LOCAL_LIMIT = 200 * 1024 * 1024;
  let db;
  let files = [];
  let activeType = 'all';
  let favoritesOnly = false;
  const $ = (id) => document.getElementById(id);
  const fileInput = $('fileInput');
  const fileRows = $('fileRows');
  const emptyState = $('emptyState');
  const toast = $('toast');
  let toastTimer;

  function openDb() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  function tx(mode, action) {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  const getAll = () => tx('readonly', (store) => store.getAll());
  const put = (record) => tx('readwrite', (store) => store.put(record));
  const remove = (id) => tx('readwrite', (store) => store.delete(id));
  function safeText(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  }
  function formatSize(bytes) {
    if (!bytes) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    return `${(bytes / 1024 ** index).toFixed(index ? 1 : 0)} ${units[index]}`;
  }
  function category(file) {
    const type = (file.type || '').toLowerCase();
    const ext = file.name.split('.').pop().toLowerCase();
    if (type.startsWith('image/')) return 'image';
    if (type.startsWith('video/')) return 'video';
    if (/pdf|word|document|text|sheet|presentation/.test(type) || ['pdf','doc','docx','txt','rtf','xls','xlsx','ppt','pptx','csv'].includes(ext)) return 'document';
    if (['zip','rar','7z','tar','gz'].includes(ext)) return 'archive';
    return 'other';
  }
  function iconFor(file) {
    const type = category(file);
    return { image: ['▧', 'image'], video: ['▶', 'video'], document: [file.name.toLowerCase().endsWith('.pdf') ? 'PDF' : '▤', file.name.toLowerCase().endsWith('.pdf') ? 'pdf' : ''], archive: ['▣', 'archive'] }[type] || ['▤', ''];
  }
  function dateLabel(value) {
    return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value));
  }
  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
  }
  function visibleFiles() {
    const query = $('searchInput').value.trim().toLocaleLowerCase('es-MX');
    let result = files.filter((file) => (!query || file.name.toLocaleLowerCase('es-MX').includes(query)) && (activeType === 'all' || category(file) === activeType) && (!favoritesOnly || file.favorite));
    const sort = $('sortSelect').value;
    result.sort((a, b) => sort === 'oldest' ? a.createdAt - b.createdAt : sort === 'name' ? a.name.localeCompare(b.name, 'es') : sort === 'size' ? b.size - a.size : b.createdAt - a.createdAt);
    return result;
  }
  function render() {
    const result = visibleFiles();
    $('fileCount').textContent = String(files.length);
    emptyState.hidden = result.length > 0;
    fileRows.innerHTML = result.map((file) => {
      const [symbol, iconClass] = iconFor(file);
      return `<div class="file-row"><div class="file-name"><span class="file-symbol ${iconClass}">${symbol}</span><span><b title="${safeText(file.name)}">${safeText(file.name)}</b><small>${safeText(file.type || 'Archivo')} · añadido ${dateLabel(file.createdAt)}</small></span></div><span class="file-meta">${formatSize(file.size)}</span><span class="file-meta">${dateLabel(file.createdAt)}</span><div class="row-actions"><button data-action="favorite" data-id="${safeText(file.id)}" aria-label="${file.favorite ? 'Quitar de favoritos' : 'Añadir a favoritos'}" title="Favorito">${file.favorite ? '★' : '☆'}</button><button data-action="download" data-id="${safeText(file.id)}" aria-label="Descargar ${safeText(file.name)}" title="Descargar">↓</button><button data-action="delete" data-id="${safeText(file.id)}" aria-label="Eliminar ${safeText(file.name)}" title="Eliminar">×</button></div></div>`;
    }).join('');
    const total = files.reduce((sum, file) => sum + file.size, 0);
    $('storageText').textContent = `${formatSize(total)} de ${formatSize(LOCAL_LIMIT)} usados`;
    $('storageFill').style.width = `${Math.min(total / LOCAL_LIMIT * 100, 100)}%`;
  }
  async function load() {
    try {
      db = await openDb();
      files = await getAll();
      render();
    } catch (error) {
      console.error(error);
      showToast('Este navegador no permite guardar archivos localmente.');
      $('storageText').textContent = 'Almacenamiento no disponible';
    }
  }
  async function addFiles(list) {
    const chosen = Array.from(list || []);
    if (!chosen.length) return;
    const current = files.reduce((sum, file) => sum + file.size, 0);
    let added = 0;
    for (const file of chosen) {
      if (current + added + file.size > LOCAL_LIMIT) {
        showToast('Se alcanzó el límite local aproximado de 200 MB.');
        break;
      }
      try {
        await put({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, name: file.name, type: file.type || '', size: file.size, createdAt: Date.now(), blob: file, favorite: false });
        added += file.size;
      } catch (error) {
        console.error(error);
        showToast(`No se pudo guardar ${file.name}. Revisa el espacio disponible.`);
        break;
      }
    }
    files = await getAll();
    render();
    if (added) showToast(chosen.length === 1 ? 'Archivo guardado en este navegador.' : 'Archivos guardados en este navegador.');
  }
  function downloadFile(file) {
    const url = URL.createObjectURL(file.blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function choose() { fileInput.click(); }
  $('chooseFiles').addEventListener('click', (event) => { event.stopPropagation(); choose(); });
  $('uploadTop').addEventListener('click', choose);
  $('emptyUpload').addEventListener('click', choose);
  $('dropZone').addEventListener('click', (event) => { if (!event.target.closest('button')) choose(); });
  $('dropZone').addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(); } });
  fileInput.addEventListener('change', () => { addFiles(fileInput.files); fileInput.value = ''; });
  const dropZone = $('dropZone');
  ['dragenter', 'dragover'].forEach((eventName) => dropZone.addEventListener(eventName, (event) => { event.preventDefault(); dropZone.classList.add('dragging'); }));
  ['dragleave', 'drop'].forEach((eventName) => dropZone.addEventListener(eventName, (event) => { event.preventDefault(); dropZone.classList.remove('dragging'); }));
  dropZone.addEventListener('drop', (event) => addFiles(event.dataTransfer.files));
  $('searchInput').addEventListener('input', render);
  $('sortSelect').addEventListener('change', render);
  $('typeFilter').addEventListener('click', () => { $('typeMenu').hidden = !$('typeMenu').hidden; });
  $('typeMenu').addEventListener('click', (event) => {
    if (!event.target.matches('button[data-type]')) return;
    activeType = event.target.dataset.type;
    $('typeFilter').innerHTML = `<span>☷</span> ${activeType === 'all' ? 'Tipo' : event.target.textContent} <span class="chevron">⌄</span>`;
    $('typeMenu').hidden = true;
    render();
  });
  document.addEventListener('click', (event) => { if (!event.target.closest('#typeMenu, #typeFilter')) $('typeMenu').hidden = true; });
  $('favoritesLink').addEventListener('click', () => { favoritesOnly = !favoritesOnly; $('favoritesLink').classList.toggle('active', favoritesOnly); $('favoritesLink').innerHTML = `<span class="nav-ico">${favoritesOnly ? '★' : '☆'}</span> ${favoritesOnly ? 'Favoritos activos' : 'Favoritos'}`; render(); });
  fileRows.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const file = files.find((item) => item.id === button.dataset.id);
    if (!file) return;
    if (button.dataset.action === 'download') downloadFile(file);
    if (button.dataset.action === 'delete') {
      if (!window.confirm(`¿Eliminar “${file.name}” de este navegador?`)) return;
      await remove(file.id);
      files = await getAll();
      render();
      showToast('Archivo eliminado.');
    }
    if (button.dataset.action === 'favorite') {
      file.favorite = !file.favorite;
      await put(file);
      files = await getAll();
      render();
    }
  });
  $('dismissNotice').addEventListener('click', () => $('dismissNotice').parentElement.remove());
  $('helpButton').addEventListener('click', () => $('infoDialog').showModal());
  $('closeDialog').addEventListener('click', () => $('infoDialog').close());
  $('dialogOk').addEventListener('click', () => $('infoDialog').close());
  $('infoDialog').addEventListener('click', (event) => { if (event.target === $('infoDialog')) $('infoDialog').close(); });
  document.addEventListener('keydown', (event) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); $('searchInput').focus(); } });
  load();
})();
