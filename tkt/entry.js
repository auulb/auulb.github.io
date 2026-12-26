const settings = {"salt":"b1y5mha+2CszovYoxL1gsA==","iterations":300000,"proofIv":"wUuXBIVp2ARiqcEL","proof":"1J070Z7CYxAdy0jwv29qRFIQzsQ0PA==","bundle":"bundle.bin"};
const form = document.querySelector('#gate');
const input = document.querySelector('#access-code');
const status = document.querySelector('#gate-status');
const submit = form.querySelector('button');
const decoder = new TextDecoder();
const bytes = (encoded) => Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));

async function verify(password) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: bytes(settings.salt), iterations: settings.iterations, hash: 'SHA-256' },
    material, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  try {
    const marker = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(settings.proofIv) }, key, bytes(settings.proof));
    return decoder.decode(marker) === 'access' ? key : null;
  } catch {
    return null;
  }
}

async function loadModule(source) {
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  try { return await import(url); }
  finally { URL.revokeObjectURL(url); }
}

async function openDashboard(key) {
  const response = await fetch(`./${settings.bundle}`, { cache: 'no-cache' });
  if (!response.ok) throw new Error('bundle');
  const encrypted = await response.arrayBuffer();
  const zipped = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(encrypted, 0, 12) }, key, encrypted.slice(12));
  const payload = await new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
  const markup = new DOMParser().parseFromString(payload.html, 'text/html');
  const style = document.createElement('style');
  style.textContent = payload.css;
  const [{ filterDashboard }, { exportExcel }] = await Promise.all([loadModule(payload.filter), loadModule(payload.workbook)]);
  globalThis.tktSession = { snapshots: payload.snapshots, filterDashboard, exportExcel };
  document.head.append(style);
  document.title = markup.title;
  document.body.classList.remove('locked');
  document.body.replaceChildren(...markup.body.childNodes);
  await loadModule(payload.app);
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  submit.disabled = true;
  status.textContent = '';
  try {
    const key = await verify(input.value);
    if (!key) {
      status.textContent = '密码不正确。';
      input.select();
      return;
    }
    input.value = '';
    await openDashboard(key);
  } catch {
    if (!form.isConnected) location.reload();
    else status.textContent = '暂时无法加载，请刷新后再试。';
  } finally {
    submit.disabled = false;
  }
});
