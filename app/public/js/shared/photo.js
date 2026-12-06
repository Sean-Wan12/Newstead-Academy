/* Child profile photos in the browser (staff screens only).
   avatar(child, size)      the child's photo, or their initials when there is none (or it fails to load)
   photoBlock(child, ...)   a large photo with Take photo / Choose picture / Remove buttons
   bindPhotoBlock(root, child, { save, remove, done })  wires those buttons; save/remove do the API calls
   Photos are cropped to a centred square and shrunk to 320 x 320 JPEG on a canvas before upload
   (aiming under 80 KB), so full-size camera pictures never leave the tablet. No libraries. */
import { html, set } from './dom.js';
import { childName, initials } from './format.js';
import { toast, confirmBox } from './ui.js';

const SIZE = 320, TARGET = 80 * 1024;
export const photoUrl = c => '/api/children/' + encodeURIComponent(c.id) + '/photo?v=' + (c.photoRev || 0);

/* size: '' (52px), 'sm' (32px) or 'lg' (120px). The name is next to it, so the image itself is decorative. */
export function avatar(child, size, name) {
  const n = name || childName(child), ini = initials(n), cls = 'avatar' + (size ? ' ' + size : '');
  if (child.hasPhoto) return html`<span class="${cls}" data-initials="${ini}"><img src="${photoUrl(child)}" alt="" loading="lazy" decoding="async"></span>`;
  return html`<span class="${cls}" aria-hidden="true">${ini}</span>`;
}

// A photo that cannot load (removed meanwhile, offline) falls back to the initials
document.addEventListener('error', e => {
  const img = e.target;
  if (img && img.tagName === 'IMG' && img.parentElement && img.parentElement.classList.contains('avatar')) {
    const box = img.parentElement; box.textContent = box.dataset.initials || ''; box.setAttribute('aria-hidden', 'true');
  }
}, true);

/* Crops the picture to a centred square and shrinks it to SIZE x SIZE JPEG. Returns { dataUrl, base64, bytes }. */
export async function shrinkPhoto(file) {
  if (!file || !/^image\//.test(file.type || 'image/')) throw new Error('Choose a photo (JPEG, PNG or similar).');
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch (e) { throw new Error('This picture could not be opened. Try another one.'); }
  const side = Math.min(bmp.width, bmp.height);
  if (side < 64) throw new Error('This picture is too small. Use one at least 64 pixels across.');
  const canvas = document.createElement('canvas'); canvas.width = SIZE; canvas.height = SIZE;
  const g = canvas.getContext('2d');
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, SIZE, SIZE);       // transparent PNGs get a white background
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  if (bmp.close) bmp.close();
  let blob = null;
  for (const q of [0.86, 0.78, 0.7, 0.6, 0.5, 0.4]) {
    blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', q));
    if (blob && blob.size <= TARGET) break;
  }
  if (!blob) throw new Error('This picture could not be prepared. Try another one.');
  const dataUrl = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(new Error('Could not read the photo')); fr.readAsDataURL(blob); });
  return { dataUrl, base64: String(dataUrl).split(',')[1], bytes: blob.size };
}

/* Opens the device's picker. camera: true asks tablets and phones to open the camera. */
function pick(root, camera) {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/*'; input.hidden = true; input.className = 'photo-input';
    if (camera) input.setAttribute('capture', 'environment');
    root.appendChild(input);                        // inside the open dialog, so the picker is allowed to open
    input.addEventListener('change', () => { const f = input.files && input.files[0]; input.remove(); resolve(f || null); });
    input.addEventListener('cancel', () => { input.remove(); resolve(null); });
    input.click();
  });
}

export function photoBlock(child, canEdit, name) {
  const n = name || childName(child);
  return html`<div class="photo-block">
    ${child.hasPhoto ? html`<span class="avatar lg" data-initials="${initials(n)}"><img src="${photoUrl(child)}" alt="Photo of ${n}"></span>` : html`<span class="avatar lg" role="img" aria-label="No photo of ${n} yet">${initials(n)}</span>`}
    ${canEdit ? html`<div class="photo-btns row">
      <button type="button" class="btn sm" data-photo="camera">Take photo</button>
      <button type="button" class="btn sm" data-photo="file">${child.hasPhoto ? 'Choose another picture' : 'Choose a picture'}</button>
      ${child.hasPhoto ? html`<button type="button" class="btn sm danger" data-photo="remove">Remove photo</button>` : ''}</div>` : ''}
  </div>`;
}

/* Wires a photoBlock: picking shows a preview in the same dialog, then save(base64) uploads it.
   done() redraws whatever the dialog showed before (the child's day or profile). */
export function bindPhotoBlock(root, child, { save, remove, done, name }) {
  const n = name || childName(child);
  root.querySelectorAll('[data-photo]').forEach(b => {
    b.onclick = async () => {
      if (b.dataset.photo === 'remove') {
        if (!(await confirmBox('Remove the photo of ' + n + '? The initials are shown instead.', 'Remove photo', true))) return done();
        try { await remove(); toast('Photo removed'); } catch (e) { toast(e.message, true); }
        return done();
      }
      const file = await pick(b.closest('dialog') || document.body, b.dataset.photo === 'camera');
      if (!file) return;
      let shot;
      try { shot = await shrinkPhoto(file); } catch (e) { toast(e.message, true); return; }
      preview(b.closest('dialog'), n, shot, save, done);
    };
  });
}

function preview(d, n, shot, save, done) {
  set(d, html`<div class="modal-form photo-preview"><header><h2 id="modal-title">Photo of ${n}</h2></header>
    <p class="intro">Cropped to a square and made small for the app (${Math.round(shot.bytes / 1024)} KB).</p>
    <p class="preview-wrap"><img class="photo-big" src="${shot.dataUrl}" alt="New photo of ${n}"></p>
    <p class="form-error" role="alert" hidden></p>
    <footer><button type="button" class="btn" data-cancel>Cancel</button><span class="spacer"></span><button type="button" class="btn primary" data-save>Use this photo</button></footer></div>`);
  const err = d.querySelector('.form-error');
  d.querySelector('[data-cancel]').onclick = () => done();
  d.querySelector('[data-save]').onclick = async e => {
    e.target.disabled = true; err.hidden = true;
    try { await save(shot.base64); toast('Photo saved'); done(); }
    catch (x) { err.textContent = x.message; err.hidden = false; e.target.disabled = false; }
  };
  if (!d.open) d.showModal();
  d.querySelector('[data-save]').focus();
}
