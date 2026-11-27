import { CREAM, PALETTE, drawButton, normalizeWord } from './engine.js';

const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const WIDTH = 1200, HEIGHT = 400;
const presets = {
  print: { x: 600, y: 273, scale: .73, angle: 0 },
  frame: { x: 600, y: 330, scale: .38, angle: 0 },
  scrapbook: { x: 475, y: 242, scale: .64, angle: -.035 },
};
const photos = {
  print: { x: 35, y: 25, w: 1130, h: 350, angle: 0 },
  frame: { x: 285, y: 44, w: 630, h: 218, angle: 0 },
  scrapbook: { x: 55, y: 43, w: 800, h: 300, angle: -.045 },
};
const $ = id => document.getElementById(id);

/** A second view of the existing particles, not a second typography generator. */
export class ButtonMemory {
  constructor(artwork, sounds, announce) {
    this.artwork = artwork;
    this.sounds = sounds;
    this.announce = announce;
    this.canvas = $('memory-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.active = false;
    this.style = 'print';
    this.tool = 'letters';
    this.image = null;
    this.uploadVersion = 0;
    this.behind = false;
    this.spacing = 0;
    this.word = { ...presets.print };
    this.currentWord = { ...this.word };
    this.photo = { zoom: 1, panX: 0, panY: 0 };
    this.currentPhoto = { ...this.photo };
    this.appearance = 1;
    this.stylePositions = {};
    this.pointers = new Map();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.canvas);
    artwork.onBeforeDraw = dt => this.update(dt);
    artwork.onRender = () => this.render();
    artwork.needsFrames = () => this.needsFrames();
    this.bind();
    this.syncControls();
    this.thumbnails();
  }

  bind() {
    document.querySelectorAll('[data-mode]').forEach(button => button.addEventListener('click', () => this.setActive(button.dataset.mode === 'memory')));
    document.querySelectorAll('[data-style]').forEach(button => button.addEventListener('click', () => this.setStyle(button.dataset.style)));
    document.querySelectorAll('[data-tool]').forEach(button => button.addEventListener('click', () => {
      this.tool = button.dataset.tool;
      this.select('data-tool', this.tool);
      this.canvas.dataset.tool = this.tool;
      this.say(this.tool === 'photo' ? 'Drag the photo to crop it. Use the zoom slider to get closer.' : 'Drag the button word, or focus the artwork and use the arrow keys.');
    }));
    $('memory-file').addEventListener('change', event => {
      const file = event.target.files[0];
      if (file) this.loadPhoto(file);
      event.target.value = '';
    });
    const drop = $('memory-drop');
    let dragDepth = 0;
    drop.addEventListener('dragenter', event => { event.preventDefault(); dragDepth++; drop.classList.add('is-dragging'); });
    drop.addEventListener('dragover', event => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; });
    drop.addEventListener('dragleave', () => { if (!--dragDepth) drop.classList.remove('is-dragging'); });
    drop.addEventListener('drop', event => {
      event.preventDefault(); dragDepth = 0; drop.classList.remove('is-dragging');
      if (event.dataTransfer.files[0]) this.loadPhoto(event.dataTransfer.files[0]);
    });
    $('replace-photo').addEventListener('click', () => $('memory-file').click());
    $('remove-photo').addEventListener('click', () => this.removePhoto());
    $('memory-word-form').addEventListener('submit', event => {
      event.preventDefault();
      const text = normalizeWord($('memory-word').value);
      if (!text || !this.artwork.generate(text)) {
        $('memory-word-error').textContent = 'Type a word or short phrase first.';
        $('memory-word').setAttribute('aria-invalid', 'true');
        return;
      }
      $('memory-word-error').textContent = '';
      $('memory-word').removeAttribute('aria-invalid');
      $('memory-word').value = text;
      $('word').value = text;
      $('word-error').textContent = ''; $('word').removeAttribute('aria-invalid');
      this.say(`Your memory now says ${text}.`);
    });
    $('memory-word').addEventListener('input', () => {
      $('memory-word-error').textContent = '';
      $('memory-word').removeAttribute('aria-invalid');
    });
    $('photo-zoom').addEventListener('input', event => { this.photo.zoom = +event.target.value; this.syncControls(); this.wake(); });
    $('letter-size').addEventListener('input', event => { this.word.scale = +event.target.value; this.syncControls(); this.wake(); });
    $('letter-rotation').addEventListener('input', event => { this.word.angle = +event.target.value * Math.PI / 180; this.syncControls(); this.wake(); });
    const applySpacing = () => {
      clearTimeout(this.spacingTimer);
      this.artwork.spacing = this.active ? this.spacing : 0;
      this.artwork.generate(this.artwork.word);
    };
    $('letter-spacing').addEventListener('input', event => {
      this.spacing = +event.target.value; this.syncControls();
      clearTimeout(this.spacingTimer); this.spacingTimer = setTimeout(applySpacing, 85);
    });
    $('letter-spacing').addEventListener('change', applySpacing);
    $('letter-behind').addEventListener('change', event => { this.behind = event.target.checked; this.wake(); });
    $('recenter-memory').addEventListener('click', () => this.recenter());
    $('save-memory').addEventListener('click', () => this.save());
    this.canvas.addEventListener('pointerdown', event => this.pointerDown(event));
    this.canvas.addEventListener('pointermove', event => this.pointerMove(event));
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) this.canvas.addEventListener(name, event => {
      this.pointers.delete(event.pointerId);
      this.startGesture();
    });
    this.canvas.addEventListener('keydown', event => {
      if (!this.image || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      const dx = (event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0);
      const dy = (event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0);
      if (this.tool === 'photo') {
        this.photo.panX = clamp(this.photo.panX + dx * .05, -1, 1);
        this.photo.panY = clamp(this.photo.panY + dy * .05, -1, 1);
      } else {
        this.word.x = clamp(this.word.x + dx * (event.shiftKey ? 25 : 5), 50, 1150);
        this.word.y = clamp(this.word.y + dy * (event.shiftKey ? 25 : 5), 25, HEIGHT - 25);
      }
      this.wake();
    });
  }

  select(attribute, value) {
    document.querySelectorAll(`[${attribute}]`).forEach(button => button.setAttribute('aria-pressed', String(button.getAttribute(attribute) === value)));
  }

  say(message) { $('memory-status').textContent = message; this.announce(message); }

  setActive(active) {
    if (active === this.active) return;
    clearTimeout(this.spacingTimer);
    this.active = active;
    document.body.classList.toggle('memory-mode', active);
    $('memory-workspace').hidden = !active;
    $('memory-panel').hidden = !active;
    this.select('data-mode', active ? 'memory' : 'typography');
    this.artwork.pointer.active = false;
    this.artwork.compact = active;
    this.artwork.spacing = active ? this.spacing : 0;
    this.artwork.generate(this.artwork.word);
    this.artwork.resize();
    $('memory-word').value = this.artwork.word;
    this.pointers.clear();
    this.resize();
    this.wake();
    this.say(active ? 'Button Memory. Bring a photograph to make a word to keep.' : 'Back to the typography playground. Your memory stays here until you remove it or close the page.');
  }

  setStyle(style) {
    this.stylePositions[this.style] = { ...this.word };
    this.style = style;
    this.word = { ...(this.stylePositions[style] || presets[style]) };
    this.select('data-style', style);
    this.syncControls(); this.wake();
  }

  recenter() {
    this.word = { ...presets[this.style] };
    this.photo = { zoom: 1, panX: 0, panY: 0 };
    this.syncControls(); this.wake();
    this.say('Photo crop and lettering position reset for this style.');
  }

  async loadPhoto(file) {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) { $('memory-error').textContent = 'Choose a JPG, PNG or WebP photograph.'; return; }
    if (file.size > 25 * 1024 * 1024) { $('memory-error').textContent = 'Choose a photograph smaller than 25 MB.'; return; }
    const version = ++this.uploadVersion;
    $('memory-error').textContent = '';
    $('memory-drop').setAttribute('aria-busy', 'true');
    this.say('Opening your photograph locally…');
    let decoded;
    try {
      if (typeof createImageBitmap === 'function') decoded = await createImageBitmap(file, { imageOrientation: 'from-image' });
      else {
        const url = URL.createObjectURL(file);
        try {
          decoded = new Image(); decoded.src = url; await decoded.decode();
        } finally { URL.revokeObjectURL(url); }
      }
      if (version !== this.uploadVersion) { decoded.close?.(); return; }
      const width = decoded.naturalWidth || decoded.width, height = decoded.naturalHeight || decoded.height;
      if (!width || !height || width * height > 50000000) throw new Error('size');
      // Limit the retained bitmap, while keeping enough detail for a 2400px export.
      const scale = Math.min(1, 4096 / Math.max(width, height));
      const local = document.createElement('canvas');
      local.width = Math.round(width * scale); local.height = Math.round(height * scale);
      local.getContext('2d').drawImage(decoded, 0, 0, local.width, local.height);
      decoded.close?.(); decoded = null;
      this.image = local;
      this.photo = { zoom: 1, panX: 0, panY: 0 };
      this.currentPhoto = { ...this.photo };
      this.appearance = this.artwork.reduced ? 1 : 0;
      this.hasPhoto(true); this.syncControls(); this.thumbnails(); this.wake();
      this.say('Your photograph is ready. Drag the lettering to place it. Nothing has left your browser.');
    } catch (error) {
      decoded?.close?.();
      if (version === this.uploadVersion) {
        $('memory-error').textContent = error.message === 'size' ? 'Choose a smaller photograph, up to 50 megapixels.' : 'This photograph could not be opened. Try another JPG, PNG or WebP.';
        this.say('The previous composition has been kept.');
      }
    } finally { if (version === this.uploadVersion) $('memory-drop').removeAttribute('aria-busy'); }
  }

  hasPhoto(value) {
    $('memory-workspace').classList.toggle('has-photo', value);
    $('memory-panel').classList.toggle('has-photo', value);
    document.querySelector('.photo-actions').hidden = !value;
    $('memory-edit-controls').disabled = !value;
    $('save-memory').disabled = !value;
  }

  removePhoto() {
    this.uploadVersion++;
    this.image = null;
    this.pointers.clear();
    $('memory-file').value = '';
    $('memory-drop').removeAttribute('aria-busy');
    $('memory-error').textContent = '';
    this.hasPhoto(false); this.thumbnails(); this.wake();
    this.say('Photograph removed from this composition.');
  }

  syncControls() {
    $('photo-zoom').value = this.photo.zoom;
    $('photo-zoom-value').textContent = `${Math.round(this.photo.zoom * 100)}%`;
    $('letter-size').value = this.word.scale;
    $('letter-size-value').textContent = `${Math.round(this.word.scale * 100)}%`;
    const degrees = Math.round(this.word.angle * 180 / Math.PI);
    $('letter-rotation').value = degrees;
    $('letter-rotation-value').textContent = `${degrees}°`;
    $('letter-spacing').value = this.spacing;
    $('letter-spacing-value').textContent = this.spacing > 0 ? `+${this.spacing}` : String(this.spacing);
  }

  wake() {
    if (this.artwork.reduced || this.artwork.motionPreference.matches) {
      this.currentWord = { ...this.word }; this.currentPhoto = { ...this.photo }; this.appearance = 1;
    }
    this.artwork.wake();
  }

  update(dt) {
    if (!this.active) return;
    const alpha = this.artwork.reduced ? 1 : 1 - Math.exp(-dt * 18);
    for (const key of Object.keys(this.word)) this.currentWord[key] += (this.word[key] - this.currentWord[key]) * alpha;
    for (const key of Object.keys(this.photo)) this.currentPhoto[key] += (this.photo[key] - this.currentPhoto[key]) * alpha;
    this.appearance = this.artwork.reduced ? 1 : Math.min(1, this.appearance + dt / .35);
  }

  needsFrames() {
    return this.active && (this.appearance < 1 || Object.keys(this.word).some(k => Math.abs(this.word[k] - this.currentWord[k]) > .001) || Object.keys(this.photo).some(k => Math.abs(this.photo[k] - this.currentPhoto[k]) > .001));
  }

  point(event) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * WIDTH / rect.width, y: (event.clientY - rect.top) * HEIGHT / rect.height };
  }

  pointerDown(event) {
    if (!this.image || event.button > 0) return;
    event.preventDefault();
    this.canvas.focus({ preventScroll: true });
    this.canvas.setPointerCapture(event.pointerId);
    this.pointers.set(event.pointerId, this.point(event));
    this.startGesture();
    this.sounds.play('click');
  }

  startGesture() {
    const points = [...this.pointers.values()];
    if (!points.length) { this.gesture = null; return; }
    this.gesture = { start: points[0], word: { ...this.word }, photo: { ...this.photo } };
    if (points.length > 1) {
      this.gesture.distance = Math.max(1, Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y));
      this.gesture.angle = Math.atan2(points[1].y - points[0].y, points[1].x - points[0].x);
    }
  }

  pointerMove(event) {
    if (!this.pointers.has(event.pointerId) || !this.gesture) return;
    event.preventDefault();
    this.pointers.set(event.pointerId, this.point(event));
    const points = [...this.pointers.values()], start = this.gesture;
    if (points.length > 1 && start.distance) {
      const distance = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
      if (this.tool === 'photo') this.photo.zoom = clamp(start.photo.zoom * distance / start.distance, 1, 4);
      else {
        this.word.scale = clamp(start.word.scale * distance / start.distance, .25, 1.25);
        const angle = Math.atan2(points[1].y - points[0].y, points[1].x - points[0].x) - start.angle;
        this.word.angle = clamp(start.word.angle + Math.atan2(Math.sin(angle), Math.cos(angle)), -.61, .61);
      }
    } else {
      const dx = points[0].x - start.start.x, dy = points[0].y - start.start.y;
      if (this.tool === 'letters') {
        this.word.x = clamp(start.word.x + dx, 50, 1150);
        this.word.y = clamp(start.word.y + dy, 25, HEIGHT - 25);
      } else {
        const p = photos[this.style], cover = Math.max(p.w / this.image.width, p.h / this.image.height) * this.photo.zoom;
        const overflowX = (this.image.width * cover - p.w) / 2, overflowY = (this.image.height * cover - p.h) / 2;
        const localX = dx * Math.cos(p.angle) + dy * Math.sin(p.angle);
        const localY = -dx * Math.sin(p.angle) + dy * Math.cos(p.angle);
        this.photo.panX = overflowX > .1 ? clamp(start.photo.panX + localX / overflowX, -1, 1) : 0;
        this.photo.panY = overflowY > .1 ? clamp(start.photo.panY + localY / overflowY, -1, 1) : 0;
      }
    }
    this.syncControls(); this.wake();
  }

  paper(ctx, x, y, w, h, colour, angle = 0) {
    ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(angle);
    ctx.shadowColor = '#73503a28'; ctx.shadowOffsetY = 5; ctx.shadowBlur = 12;
    ctx.fillStyle = colour; ctx.fillRect(-w / 2, -h / 2, w, h); ctx.restore();
  }

  photoLayer(ctx, style, settled) {
    const p = photos[style], state = settled ? this.photo : this.currentPhoto;
    if (style === 'scrapbook') {
      this.paper(ctx, p.x - 18, p.y - 18, p.w + 36, p.h + 36, PALETTE[1], .025);
      this.paper(ctx, p.x - 14, p.y - 14, p.w + 28, p.h + 50, CREAM, p.angle);
    } else if (style === 'frame') this.paper(ctx, p.x - 28, p.y - 28, p.w + 56, p.h + 56, PALETTE[1]);
    else this.paper(ctx, p.x - 10, p.y - 10, p.w + 20, p.h + 20, CREAM);
    ctx.save(); ctx.translate(p.x + p.w / 2, p.y + p.h / 2); ctx.rotate(p.angle);
    ctx.beginPath(); ctx.rect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.clip();
    if (this.image) {
      const scale = Math.max(p.w / this.image.width, p.h / this.image.height) * state.zoom;
      const width = this.image.width * scale, height = this.image.height * scale;
      ctx.globalAlpha = settled ? 1 : this.appearance;
      ctx.drawImage(this.image, -width / 2 + state.panX * (width - p.w) / 2, -height / 2 + state.panY * (height - p.h) / 2, width, height);
    } else { ctx.fillStyle = PALETTE[1]; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
    ctx.restore();
    if (style === 'scrapbook') {
      this.paper(ctx, 900, 142, 245, 126, PALETTE[1], .025);
      ctx.save(); ctx.strokeStyle = '#a3293d88'; ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.moveTo(922, 233); ctx.lineTo(1124, 233); ctx.stroke(); ctx.restore();
    }
  }

  decoration(ctx, style) {
    const p = photos[style];
    ctx.save(); ctx.translate(p.x + p.w / 2, p.y + p.h / 2); ctx.rotate(p.angle);
    ctx.strokeStyle = style === 'frame' ? PALETTE[1] : CREAM;
    ctx.lineWidth = style === 'frame' ? 24 : 15;
    ctx.strokeRect(-p.w / 2 - 5, -p.h / 2 - 5, p.w + 10, p.h + 10);
    if (style === 'frame') {
      ctx.strokeStyle = '#a3293d'; ctx.lineWidth = 1.2;
      ctx.strokeRect(-p.w / 2 - 15, -p.h / 2 - 15, p.w + 30, p.h + 30);
      ctx.strokeStyle = CREAM; ctx.lineWidth = 2;
      ctx.strokeRect(-p.w / 2 - 22, -p.h / 2 - 22, p.w + 44, p.h + 44);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        ctx.beginPath(); ctx.arc(sx * (p.w / 2 + 16), sy * (p.h / 2 + 16), 7, 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.restore();
    if (style === 'scrapbook') {
      ctx.save(); ctx.globalAlpha = .83;
      for (const [x, y, angle] of [[155, 31, -.15], [741, 35, .16]]) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
        ctx.fillStyle = PALETTE[1]; ctx.fillRect(-58, -14, 116, 30);
        ctx.strokeStyle = '#a3293d22'; ctx.lineWidth = .7;
        ctx.beginPath(); ctx.moveTo(-54, -9); ctx.lineTo(53, -9); ctx.stroke(); ctx.restore();
      }
      ctx.restore();
      const accents = [
        { x: 55, y: 93, radius: 26, shape: 'flower', colour: PALETTE[2] },
        { x: 846, y: 326, radius: 28, shape: 'round', colour: PALETTE[0] },
      ];
      accents.forEach(b => drawButton(ctx, { ...b, tx: b.x, ty: b.y, scale: 1, rotation: .2, baseRotation: .2, material: 'glossy', holes: 4 }));
    }
  }

  lettering(ctx, settled, style = this.style, thumbnail = false) {
    const word = thumbnail ? presets[style] : settled ? this.word : this.currentWord;
    ctx.save(); ctx.translate(word.x, word.y); ctx.rotate(word.angle); ctx.scale(word.scale, word.scale); ctx.translate(-600, -205);
    this.artwork.thread(ctx, settled);
    for (const b of [...(settled ? [] : this.artwork.retiring || []), ...this.artwork.buttons]) drawButton(ctx, b, settled);
    ctx.restore();
  }

  compose(ctx, style = this.style, settled = false, thumbnail = false) {
    ctx.fillStyle = CREAM; ctx.fillRect(0, 0, WIDTH, HEIGHT);
    this.photoLayer(ctx, style, settled);
    if (this.behind) this.lettering(ctx, settled, style, thumbnail);
    this.decoration(ctx, style);
    if (!this.behind) this.lettering(ctx, settled, style, thumbnail);
  }

  render() {
    if (!this.active) return;
    const ctx = this.ctx;
    ctx.setTransform(this.canvas.width / WIDTH, 0, 0, this.canvas.height / HEIGHT, 0, 0);
    this.compose(ctx);
    const label = `${this.image ? 'Your photograph' : 'No photograph yet'}, ${this.artwork.word} in individual buttons, ${this.style === 'print' ? 'Memory Print' : this.style === 'frame' ? 'Little Frame' : 'Scrapbook'} composition. Use arrow keys to move ${this.tool === 'photo' ? 'the photo' : 'the lettering'}.`;
    if (label !== this.lastLabel) { this.canvas.setAttribute('aria-label', label); this.lastLabel = label; }
  }

  thumbnails() {
    document.querySelectorAll('[data-style]').forEach(button => {
      const canvas = button.querySelector('canvas'), ctx = canvas.getContext('2d');
      canvas.width = 180; canvas.height = 144;
      const style = button.dataset.style;
      ctx.fillStyle = CREAM; ctx.fillRect(0, 0, 180, 144);
      ctx.save(); ctx.translate(90, 70); ctx.rotate(style === 'scrapbook' ? -.075 : 0);
      const framed = style !== 'print';
      ctx.shadowColor = '#73503a25'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 3;
      ctx.fillStyle = style === 'frame' ? PALETTE[1] : CREAM;
      ctx.fillRect(-75, -58, 150, 116);
      ctx.shadowColor = 'transparent';
      const x = framed ? -64 : -73, y = framed ? -47 : -56, w = framed ? 128 : 146, h = framed ? 83 : 112;
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
      if (this.image) {
        const scale = Math.max(w / this.image.width, h / this.image.height);
        ctx.drawImage(this.image, -this.image.width * scale / 2, y + h / 2 - this.image.height * scale / 2, this.image.width * scale, this.image.height * scale);
      } else { ctx.fillStyle = PALETTE[1]; ctx.fillRect(x, y, w, h); }
      ctx.restore();
      if (style === 'frame') { ctx.strokeStyle = '#a3293d88'; ctx.lineWidth = 1; ctx.strokeRect(-70, -53, 140, 105); }
      for (let i = 0; i < 3; i++) {
        const b = this.artwork.buttons[i];
        if (b) drawButton(ctx, { ...b, x: (i - 1) * 17, y: framed ? 47 : 34, radius: 6, scale: 1 });
      }
      if (style === 'scrapbook') { ctx.fillStyle = '#f2d9b1bb'; ctx.fillRect(-55, -63, 40, 14); }
      ctx.restore();
    });
  }

  async exportPNG() {
    if (!this.image) throw new Error('Choose a photograph first.');
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH * 2; canvas.height = HEIGHT * 2;
    const ctx = canvas.getContext('2d'); ctx.scale(2, 2);
    this.compose(ctx, this.style, true);
    return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not create the memory PNG.')), 'image/png'));
  }

  async save() {
    const button = $('save-memory');
    button.disabled = true; button.setAttribute('aria-busy', 'true');
    try {
      const blob = await this.exportPNG(), url = URL.createObjectURL(blob);
      const link = document.createElement('a'); link.href = url;
      link.download = `button-memory-${this.artwork.word.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 32) || 'memory'}.png`;
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      this.say('Memory saved as a 2400 × 800 PNG. Just your artwork, ready to keep.');
    } catch { this.say('Your memory could not be saved. Please try again.'); }
    finally { button.disabled = !this.image; button.removeAttribute('aria-busy'); }
  }

  resize() {
    if (!this.active) return;
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.width * HEIGHT / WIDTH * dpr);
    this.render();
  }
}
