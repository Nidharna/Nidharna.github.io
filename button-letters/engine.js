/* The artwork is canvas all the way down: raster glyph → medial contours →
   individually packed buttons → spring particles → the same renderer for PNG. */
export const PALETTE = ['#C33148', '#F2D9B1', '#A8C255'];
export const CREAM = '#FFFBEA';
const TAU = Math.PI * 2;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const sprites = new Map();

export function randomSeed(seed = 12345) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

function tint(hex, amount) {
  const rgb = hex.startsWith('#') ? hex.match(/[a-f\d]{2}/gi).map(v => parseInt(v, 16)) : hex.match(/[\d.]+/g).slice(0, 3).map(Number);
  return `rgb(${rgb.map(v => Math.round(amount > 0 ? v + (255 - v) * amount : v * (1 + amount))).join(',')})`;
}

function outline(ctx, shape, r) {
  ctx.beginPath();
  if (shape === 'heart') {
    ctx.moveTo(0, r * .86);
    ctx.bezierCurveTo(-r * .28, r * .55, -r * 1.06, r * .06, -r * .93, -r * .49);
    ctx.bezierCurveTo(-r * .82, -r * 1.03, -r * .23, -r * 1.07, 0, -r * .59);
    ctx.bezierCurveTo(r * .23, -r * 1.07, r * .82, -r * 1.03, r * .93, -r * .49);
    ctx.bezierCurveTo(r * 1.06, r * .06, r * .28, r * .55, 0, r * .86);
  } else if (shape === 'flower') {
    for (let i = 0; i <= 180; i++) {
      const a = i / 180 * TAU - Math.PI / 2;
      // The outer silhouette of five overlapping circular petals, not a star.
      let edge = .5;
      for (let petal = 0; petal < 5; petal++) {
        const angle = a - (petal / 5 * TAU - Math.PI / 2);
        const discriminant = .47 ** 2 - (.53 * Math.sin(angle)) ** 2;
        if (discriminant >= 0) edge = Math.max(edge, .53 * Math.cos(angle) + Math.sqrt(discriminant));
      }
      const radius = r * edge;
      const x = Math.cos(a) * radius, y = Math.sin(a) * radius;
      if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
  } else if (shape === 'square') ctx.roundRect(-r * .88, -r * .88, r * 1.76, r * 1.76, r * .22);
  else ctx.arc(0, 0, r, 0, TAU);
  ctx.closePath();
}

/** Bake physical lighting once, rather than hundreds of gradients per frame. */
export function buttonSprite(shape = 'round', colour = PALETTE[0], material = 'glossy', holes = 4) {
  const key = `${shape}/${colour}/${material}/${holes}`;
  if (sprites.has(key)) return sprites.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 160;
  const ctx = canvas.getContext('2d');
  const r = 53;
  ctx.translate(80, 75);
  let pigment = colour;
  if (material === 'pearl') pigment = tint(colour, .39);
  if (material === 'chocolate') pigment = tint(colour, -.25);
  ctx.shadowColor = '#69402048';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 7;
  const body = ctx.createLinearGradient(-r * .65, -r, r * .5, r);
  body.addColorStop(0, tint(pigment, .3));
  body.addColorStop(.24, tint(pigment, .08));
  body.addColorStop(.65, pigment);
  body.addColorStop(1, tint(pigment, -.28));
  outline(ctx, shape, r);
  ctx.fillStyle = body; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = tint(pigment, -.2); ctx.lineWidth = 1.5; ctx.stroke();
  outline(ctx, shape, r * .95);
  ctx.strokeStyle = tint(pigment, .48); ctx.lineWidth = 2; ctx.stroke();

  // A raised rim and a concave face, as on a moulded sewing button.
  const bowl = ctx.createRadialGradient(9, 12, 3, 0, -8, r * .85);
  bowl.addColorStop(0, tint(pigment, .02));
  bowl.addColorStop(.78, pigment);
  bowl.addColorStop(1, tint(pigment, -.22));
  outline(ctx, shape, r * .79);
  ctx.fillStyle = bowl; ctx.fill();
  ctx.strokeStyle = tint(pigment, -.16); ctx.lineWidth = 2; ctx.stroke();
  outline(ctx, shape, r * .83);
  ctx.strokeStyle = tint(pigment, .23); ctx.lineWidth = 1.2; ctx.stroke();

  ctx.save();
  outline(ctx, shape, r * .91); ctx.clip();
  if (material === 'fabric') {
    ctx.fillStyle = tint(pigment, .62); ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.fillStyle = tint(pigment, -.02);
    ctx.globalAlpha = .53;
    for (let p = -60; p < 65; p += 20) { ctx.fillRect(p, -r, 10, r * 2); ctx.fillRect(-r, p, r * 2, 10); }
    ctx.globalAlpha = .25;
    ctx.strokeStyle = tint(pigment, -.65); ctx.lineWidth = .6;
    for (let p = -60; p < 65; p += 3) { ctx.beginPath(); ctx.moveTo(p, -r); ctx.lineTo(p, r); ctx.stroke(); }
    ctx.globalAlpha = 1;
  } else {
    const gloss = ctx.createRadialGradient(-22, -30, 1, -10, -14, 61);
    gloss.addColorStop(0, `rgba(255,255,255,${material === 'chocolate' ? .22 : .65})`);
    gloss.addColorStop(.23, 'rgba(255,255,255,.16)');
    gloss.addColorStop(.57, 'rgba(255,255,255,0)');
    ctx.fillStyle = gloss; ctx.fillRect(-r, -r, r * 2, r * 2);
    if (material === 'pearl') {
      ctx.save(); ctx.rotate(-.7); ctx.scale(.36, 1);
      const nacre = ctx.createLinearGradient(-r, 0, r, 0);
      nacre.addColorStop(0, '#fffbea00'); nacre.addColorStop(.5, '#fffbeaaa'); nacre.addColorStop(1, '#fffbea00');
      ctx.fillStyle = nacre; ctx.fillRect(-r, -r, r * 2, r * 2); ctx.restore();
    }
    ctx.beginPath(); ctx.ellipse(-19, -33, 14, 5, -.45, 0, TAU);
    ctx.fillStyle = `rgba(255,255,255,${material === 'chocolate' ? .16 : .5})`; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, r * .94, Math.PI * 1.05, Math.PI * 1.64);
    ctx.strokeStyle = '#fffbea99'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.restore();

  const holesAt = holes === 2 ? [[-11, 0], [11, 0]] : [[-9, -9], [9, -9], [-9, 9], [9, 9]];
  for (const [x, y] of holesAt) {
    ctx.beginPath(); ctx.arc(x, y + 1, 5.4, 0, TAU); ctx.fillStyle = tint(pigment, .55); ctx.fill();
    const hole = ctx.createLinearGradient(x, y - 5, x, y + 5);
    hole.addColorStop(0, '#482924'); hole.addColorStop(.5, '#73503a'); hole.addColorStop(1, '#d4b98c');
    ctx.beginPath(); ctx.arc(x, y - .6, 4.2, 0, TAU); ctx.fillStyle = hole; ctx.fill();
  }
  if (sprites.size > 160) sprites.clear();
  sprites.set(key, canvas);
  return canvas;
}

export function drawButton(ctx, button, settled = false) {
  const r = button.radius * (settled ? 1 : button.scale);
  if (r < .1) return;
  ctx.save();
  ctx.translate(settled ? button.tx : button.x, settled ? button.ty : button.y);
  ctx.rotate(settled ? button.baseRotation : button.rotation);
  const sprite = buttonSprite(button.shape, button.colour, button.material, button.holes);
  ctx.drawImage(sprite, -r * 80 / 53, -r * 75 / 53, r * 160 / 53, r * 160 / 53);
  ctx.restore();
}

/** Zhang–Suen thinning preserves counters, branches and continuous glyph strokes. */
function skeletonize(mask, w, h) {
  const pixels = mask.slice();
  const neighbours = [-w, -w + 1, 1, w + 1, w, w - 1, -1, -w - 1];
  let changed = true;
  for (let iteration = 0; changed && iteration < 100; iteration++) {
    changed = false;
    for (let pass = 0; pass < 2; pass++) {
      const remove = [];
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (!pixels[i]) continue;
        const p = neighbours.map(n => pixels[i + n]);
        const count = p.reduce((a, b) => a + b, 0);
        if (count < 2 || count > 6) continue;
        let transitions = 0;
        for (let j = 0; j < 8; j++) if (!p[j] && p[(j + 1) % 8]) transitions++;
        if (transitions !== 1) continue;
        if (pass === 0 ? (p[0] * p[2] * p[4] || p[2] * p[4] * p[6]) : (p[0] * p[2] * p[6] || p[0] * p[4] * p[6])) continue;
        remove.push(i);
      }
      if (remove.length) changed = true;
      for (const i of remove) pixels[i] = 0;
    }
  }
  return pixels;
}

function distanceField(mask, w, h) {
  const d = Float32Array.from(mask, v => v ? 1e4 : 0);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    d[i] = Math.min(d[i], d[i - 1] + 1, d[i - w] + 1, d[i - w - 1] + 1.414, d[i - w + 1] + 1.414);
  }
  for (let y = h - 2; y > 0; y--) for (let x = w - 2; x > 0; x--) {
    const i = y * w + x;
    d[i] = Math.min(d[i], d[i + 1] + 1, d[i + w] + 1, d[i + w - 1] + 1.414, d[i + w + 1] + 1.414);
  }
  return d;
}

export function normalizeWord(value) {
  return Array.from(value.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, '').trim().replace(/\s+/g, ' ')).slice(0, 24).join('');
}

function splitLines(text) {
  const characters = Array.from(text);
  if (characters.length <= 12) return [text];
  const spaces = [...text.matchAll(/ /g)].map(m => m.index);
  const middle = spaces.sort((a, b) => Math.abs(a - text.length / 2) - Math.abs(b - text.length / 2))[0];
  return middle ? [text.slice(0, middle), text.slice(middle + 1)] : [characters.slice(0, Math.ceil(characters.length / 2)).join(''), characters.slice(Math.ceil(characters.length / 2)).join('')];
}

export function generateTargets(text, seed = 45, spacing = 0) {
  const rand = randomSeed(seed);
  const maskCanvas = document.createElement('canvas');
  const w = maskCanvas.width = 600, h = maskCanvas.height = 205;
  const ctx = maskCanvas.getContext('2d', { willReadFrequently: true });
  const lines = splitLines(text);
  let fontSize = lines.length === 1 ? 183 : 108;
  ctx.font = `700 ${fontSize}px Montreal, sans-serif`;
  const longest = Math.max(...lines.map(line => ctx.measureText(line).width + Math.max(0, Array.from(line).length - 1) * fontSize * spacing / 100));
  fontSize *= Math.min(1, 520 / longest);
  ctx.font = `700 ${fontSize}px Montreal, sans-serif`;
  ctx.fillStyle = '#000'; ctx.textAlign = 'center';
  const lineHeight = fontSize * .96;
  const metrics = lines.map(line => ctx.measureText(line));
  const top = (h - (metrics[0].actualBoundingBoxAscent + metrics.at(-1).actualBoundingBoxDescent + (lines.length - 1) * lineHeight)) / 2;
  if (lines.length === 1) { ctx.translate(0, h / 2); ctx.scale(1, 1.16); ctx.translate(0, -h / 2); }
  lines.forEach((line, i) => {
    const baseline = top + metrics[0].actualBoundingBoxAscent + i * lineHeight;
    if (!spacing) { ctx.fillText(line, w / 2, baseline); return; }
    const chars = Array.from(line), tracking = fontSize * spacing / 100;
    const width = chars.reduce((sum, char) => sum + ctx.measureText(char).width, 0) + (chars.length - 1) * tracking;
    let x = (w - width) / 2;
    ctx.textAlign = 'left';
    for (const char of chars) { ctx.fillText(char, x, baseline); x += ctx.measureText(char).width + tracking; }
    ctx.textAlign = 'center';
  });
  const data = ctx.getImageData(0, 0, w, h).data;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3] > 128 ? 1 : 0;
  const distance = distanceField(mask, w, h);
  const skeleton = skeletonize(mask, w, h);
  const candidates = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (skeleton[i]) candidates.push({ x: x * 2, y: y * 2, radius: clamp(distance[i] * 2 * (.62 + rand() * .6), 10, 28), priority: rand() });
  }
  // Large buttons establish the skeleton; the second pass closes little gaps.
  candidates.sort((a, b) => a.priority - b.priority);
  const targets = [];
  for (const c of candidates) {
    if (targets.every(p => Math.hypot(c.x - p.x, c.y - p.y) > (c.radius + p.radius) * .84)) targets.push(c);
  }
  candidates.sort((a, b) => a.priority - b.priority);
  for (const c of candidates) {
    const available = Math.min(...targets.map(p => Math.hypot(c.x - p.x, c.y - p.y) - p.radius * .9));
    const radius = Math.min(c.radius, available);
    if (radius >= 7.5) targets.push({ ...c, radius: radius * .94 });
  }
  // Tiny buttons nest along the original letter contours, never inside counters.
  for (let y = 3; y < h - 3; y += 3) for (let x = 3; x < w - 3; x += 3) {
    const i = y * w + x;
    if (!mask[i] || distance[i] < 1.5 || distance[i] > 3.5 || rand() > .3) continue;
    const radius = 6 + rand() * 3;
    const touching = targets.some(p => Math.hypot(x * 2 - p.x, y * 2 - p.y) < (radius + p.radius) * 1.16);
    if (touching && targets.every(p => Math.hypot(x * 2 - p.x, y * 2 - p.y) > (radius + p.radius) * .86)) targets.push({ x: x * 2, y: y * 2, radius });
  }
  // A slight rim-to-rim overlap makes a continuous, sewn letter rather than dotted type.
  return targets.map(p => ({ ...p, radius: p.radius * (p.radius > 7 ? 1.13 : 1) })).sort((a, b) => a.x - b.x || a.y - b.y);
}

export class ButtonLetters {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.buttons = [];
    this.loose = [];
    this.word = 'dream';
    this.shape = 'round'; this.material = 'glossy'; this.colour = 'mix'; this.motion = 'wiggle';
    this.pointer = { x: -1e4, y: -1e4, active: false };
    this.paused = false; this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.clock = 0; this.lastFrame = 0; this.frameID = null; this.sewProgress = 0;
    this.scatterTime = 0; this.scatterDuration = 0; this.seed = 45;
    this.spacing = 0;
    this.handmade = true;
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
    this.motionPreference.addEventListener('change', e => { this.reduced = e.matches; this.settle(); this.wake(); });
    canvas.addEventListener('pointermove', e => this.setPointer(e));
    canvas.addEventListener('pointerdown', e => { this.setPointer(e); this.interact(e); });
    canvas.addEventListener('pointerleave', () => { this.pointer.active = false; });
    canvas.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') this.pointer.active = false; });
    canvas.addEventListener('pointercancel', () => { this.pointer.active = false; });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(this.frameID); this.frameID = null; } else this.wake(); });
    this.resize();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.width = rect.width; this.height = rect.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(rect.width * dpr); this.canvas.height = Math.round(rect.height * dpr);
    this.dpr = dpr;
    this.zoom = Math.min(rect.width / 1200, (rect.height - (this.compact ? 12 : 20)) / (this.compact ? 340 : 360));
    this.offsetX = (rect.width - 1200 * this.zoom) / 2;
    this.offsetY = (rect.height - 410 * this.zoom) / 2 - (rect.width < 600 ? 0 : 6);
    this.draw();
  }

  setPointer(event) {
    const r = this.canvas.getBoundingClientRect();
    this.pointer = { x: (event.clientX - r.left - this.offsetX) / this.zoom, y: (event.clientY - r.top - this.offsetY) / this.zoom, active: true };
    this.wake();
  }

  interact() {
    if (this.paused || this.reduced) return;
    if (this.motion === 'scatter') { this.scatter(.65); return; }
    if (this.motion === 'sew') { this.sewProgress = 0; this.onInteraction?.('sew'); this.wake(); return; }
    let touched = false;
    for (const b of [...this.buttons, ...this.loose]) {
      const d = Math.hypot(b.x - this.pointer.x, b.y - this.pointer.y);
      if (d < 105) { touched = true; b.vy -= this.motion === 'bounce' ? 20 : 6; b.vr += (Math.random() - .5) * .2; }
    }
    if (touched) this.onInteraction?.(this.motion);
  }

  makeButton(target, i, initial = false) {
    const rand = randomSeed(i * 461 + this.seed);
    const baseRotation = (rand() - .5) * .7;
    const b = {
      tx: target.x, ty: target.y, x: target.x + (initial ? (rand() - .5) * 120 : 0), y: target.y + (initial ? 80 + rand() * 140 : 0),
      radius: target.radius, rotation: baseRotation + (initial ? (rand() - .5) * 2 : 0), baseRotation,
      scale: initial ? .15 : 1, targetScale: 1, vx: 0, vy: 0, vr: 0, vs: 0,
      shape: this.pickShape(i), colour: this.pickColour(i), material: this.material,
      holes: rand() > .72 ? 2 : 4, phase: rand() * TAU, idle: rand() > .9, hover: false,
    };
    return b;
  }

  pickShape(i) {
    // A handmade mix for Round; the other selectors give an intentional uniform shape.
    return this.shape !== 'round' || !this.handmade ? this.shape : (i % 11 === 3 ? 'heart' : i % 9 === 5 ? 'flower' : i % 23 === 10 ? 'square' : 'round');
  }

  pickColour(i) { return this.colour === 'mix' ? PALETTE[[0, 1, 0, 2, 1, 0, 2][i % 7]] : this.colour; }

  generate(word, initial = false) {
    const targets = generateTargets(word, this.seed, this.spacing);
    if (!targets.length) return false;
    this.word = word;
    const old = this.buttons.slice();
    // Nearest-neighbour assignment keeps existing physical buttons alive between words.
    this.buttons = targets.map((target, i) => {
      let best = -1, distance = Infinity;
      for (let j = 0; j < old.length; j++) {
        if (!old[j]) continue;
        const d = (old[j].x - target.x) ** 2 + (old[j].y - target.y) ** 2;
        if (d < distance) { best = j; distance = d; }
      }
      if (best < 0) return this.makeButton(target, i, !this.reduced && !this.paused);
      const b = old[best]; old[best] = null;
      b.tx = target.x; b.ty = target.y; b.radius = target.radius; b.targetScale = 1;
      b.shape = this.pickShape(i); b.colour = this.pickColour(i); b.material = this.material;
      return b;
    });
    // Leftover buttons shrink into the composition instead of disappearing in one frame.
    this.retiring = old.filter(Boolean).map(b => ({ ...b, targetScale: 0, tx: 600, ty: 205 }));
    this.sewProgress = 0; this.scatterDuration = 0;
    const decoration = [
      { x: 135, y: 60, radius: 26, shape: 'flower', colour: PALETTE[2] },
      { x: 160, y: 356, radius: 19, shape: 'round', colour: PALETTE[2] },
      { x: 1120, y: 303, radius: 30, shape: 'flower', colour: PALETTE[0] },
      { x: 1170, y: 130, radius: 14, shape: 'round', colour: PALETTE[1] },
      { x: 1077, y: 382, radius: 14, shape: 'round', colour: PALETTE[0] },
    ];
    if (!this.loose.length) this.loose = decoration.map((t, i) => ({ ...this.makeButton(t, i + 900, initial && !this.reduced), shape: t.shape, colour: t.colour, idle: false }));
    if (this.reduced || this.paused) this.settle();
    this.canvas.setAttribute('aria-label', `The word ${word}, made from ${this.buttons.length} decorative sewing buttons. Move or tap to play.`);
    this.wake();
    return true;
  }

  customize(property, value) {
    this[property] = value;
    if (property === 'shape') this.handmade = false;
    for (const [i, b] of this.buttons.entries()) {
      b.shape = this.pickShape(i); b.colour = this.pickColour(i); b.material = this.material;
      if (!this.reduced && !this.paused) { b.vs = -.025; b.vr += (i % 2 ? 1 : -1) * .025; }
    }
    this.wake();
  }

  selectMotion(mode) {
    this.motion = mode; this.sewProgress = 0;
    if (mode === 'scatter') this.scatter(.75);
    else if (mode === 'bounce' && !this.reduced && !this.paused) {
      this.buttons.forEach((b, i) => { b.vy = -8 - Math.sin(i * .7) * 5; });
    } else if (mode === 'wiggle' && !this.reduced && !this.paused) this.buttons.forEach((b, i) => { b.vr = Math.sin(i * 1.7) * .045; });
    if (this.reduced || this.paused) this.settle();
    if (mode !== 'scatter' && !this.paused) this.onInteraction?.(mode);
    this.wake();
  }

  scatter(strength = 1) {
    if (this.reduced || this.paused) { this.settle(); this.draw(); return; }
    this.onInteraction?.(strength >= 1 ? 'shake' : 'scatter');
    this.scatterTime = this.clock; this.scatterDuration = .95;
    this.buttons.forEach((b, i) => {
      const rand = randomSeed(i * 73 + Math.floor(this.clock * 1000));
      const a = rand() * TAU, distance = (95 + rand() * 190) * strength;
      b.scatterX = Math.cos(a) * distance; b.scatterY = Math.sin(a) * distance * .7;
      b.vx += Math.cos(a) * 12 * strength; b.vy += Math.sin(a) * 12 * strength;
      b.vr += (rand() - .5) * .4;
    });
    this.wake();
  }

  settle() {
    for (const b of [...this.buttons, ...this.loose]) { b.x = b.tx; b.y = b.ty; b.rotation = b.baseRotation; b.scale = 1; b.vx = b.vy = b.vr = b.vs = 0; }
    this.retiring = []; this.scatterDuration = 0;
    if (this.motion === 'sew') this.sewProgress = 1;
  }

  setPaused(value) {
    this.paused = value;
    this.pointer.active = false;
    this.wake();
  }

  wake() {
    if (this.frameID === null && !document.hidden) { this.lastFrame = performance.now(); this.frameID = requestAnimationFrame(t => this.frame(t)); }
  }

  frame(now) {
    this.frameID = null;
    const dt = Math.min((now - this.lastFrame) / 1000, .035); this.lastFrame = now;
    if (!this.paused && !this.reduced) {
      this.clock += dt;
      const steps = Math.max(1, Math.ceil(dt * 120)), step = dt * 60 / steps;
      for (let i = 0; i < steps; i++) this.integrate(step);
      if (this.motion === 'sew') this.sewProgress = Math.min(1, this.sewProgress + dt / 4.5);
    }
    this.onBeforeDraw?.(dt);
    this.draw();
    if ((!this.paused && !this.reduced) || this.needsFrames?.()) this.frameID = requestAnimationFrame(t => this.frame(t));
  }

  integrate(step) {
    const progress = this.scatterDuration ? (this.clock - this.scatterTime) / this.scatterDuration : 1;
    const scatter = progress < 1 ? Math.sin(Math.PI * Math.min(1, progress * 1.35)) ** 2 : 0;
    if (progress >= 1) this.scatterDuration = 0;
    let enteredButton = false;
    for (const b of [...this.buttons, ...(this.retiring || []), ...this.loose]) {
      let tx = b.tx + (b.scatterX || 0) * scatter, ty = b.ty + (b.scatterY || 0) * scatter;
      let rotation = b.baseRotation;
      if (b.idle && !scatter) { ty += Math.sin(this.clock * .7 + b.phase) * .8; rotation += Math.sin(this.clock * .55 + b.phase) * .018; }
      const dx = b.x - this.pointer.x, dy = b.y - this.pointer.y, distance = Math.hypot(dx, dy);
      const near = this.pointer.active && distance < 90;
      if (near && !b.hover) enteredButton = true;
      if (near && !scatter) {
        const force = (1 - distance / 90) ** 2;
        tx += dx / (distance || 1) * 17 * force; ty += dy / (distance || 1) * 17 * force;
        if (this.motion === 'wiggle') rotation += Math.sin(this.clock * 16 + b.phase) * .2 * force;
        if (this.motion === 'bounce' && !b.hover) b.vy -= 9;
      }
      b.hover = near;
      const damping = Math.pow(.78, step);
      b.vx = (b.vx + (tx - b.x) * .085 * step) * damping;
      b.vy = (b.vy + (ty - b.y) * .085 * step) * damping;
      b.vr = (b.vr + (rotation - b.rotation) * .07 * step) * damping;
      b.vs = (b.vs + (b.targetScale - b.scale) * .09 * step) * damping;
      b.x += b.vx * step; b.y += b.vy * step; b.rotation += b.vr * step; b.scale += b.vs * step;
    }
    this.retiring = this.retiring?.filter(b => b.scale > .015) || [];
    if (enteredButton && ['wiggle', 'bounce'].includes(this.motion)) this.onInteraction?.(this.motion, { hover: true });
  }

  thread(ctx, settled = false) {
    if (this.motion !== 'sew' || this.buttons.length < 2) return;
    // Walk the nearest unsewn button; avoid artificial long cross-letter diagonals.
    if (!this.threadOrder || this.threadOrder.buttons !== this.buttons) {
      const pool = this.buttons.slice(), order = [pool.shift()];
      while (pool.length) {
        const p = order.at(-1);
        let best = 0, distance = Infinity;
        pool.forEach((b, i) => { const d = Math.hypot(b.tx - p.tx, b.ty - p.ty); if (d < distance) { best = i; distance = d; } });
        order.push(pool.splice(best, 1)[0]);
      }
      this.threadOrder = { buttons: this.buttons, order };
    }
    const order = this.threadOrder.order;
    const amount = (settled ? 1 : this.sewProgress) * (order.length - 1);
    ctx.save(); ctx.lineWidth = 1.65; ctx.lineCap = 'round'; ctx.strokeStyle = '#a3293d';
    ctx.shadowColor = '#69402024'; ctx.shadowBlur = 2; ctx.shadowOffsetY = 2;
    ctx.beginPath();
    for (let i = 1; i <= Math.ceil(amount); i++) {
      const a = order[i - 1], b = order[i]; if (!b) break;
      const f = Math.min(1, amount - i + 1);
      const ax = settled ? a.tx : a.x, ay = settled ? a.ty : a.y;
      const bx = settled ? b.tx : b.x, by = settled ? b.ty : b.y;
      const x = ax + (bx - ax) * f, y = ay + (by - ay) * f;
      ctx.moveTo(ax, ay); ctx.quadraticCurveTo((ax + x) / 2, (ay + y) / 2 + Math.min(13, Math.hypot(x - ax, y - ay) * .14), x, y);
    }
    ctx.stroke(); ctx.restore();
    if (!settled && amount < order.length - 1) {
      const index = Math.floor(amount), a = order[index], b = order[index + 1];
      if (a && b) {
        const t = amount % 1, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
        ctx.save();ctx.translate(x, y);ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
        ctx.beginPath();ctx.moveTo(-13, 0);ctx.lineTo(13, 0);ctx.strokeStyle = '#76534a';ctx.lineWidth = 2;ctx.stroke();ctx.restore();
      }
    }
  }

  draw() {
    if (!this.width) return;
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.translate(this.offsetX, this.offsetY); ctx.scale(this.zoom, this.zoom);
    this.thread(ctx);
    for (const b of [...this.loose, ...(this.retiring || []), ...this.buttons]) drawButton(ctx, b);
    this.onRender?.();
  }

  async exportPNG() {
    // Export targets, not transient scatter positions, so the saved design is always complete.
    const all = [...this.buttons, ...this.loose];
    const left = Math.min(...all.map(b => b.tx - b.radius)) - 50;
    const top = Math.min(...all.map(b => b.ty - b.radius)) - 50;
    const right = Math.max(...all.map(b => b.tx + b.radius)) + 50;
    const bottom = Math.max(...all.map(b => b.ty + b.radius)) + 60;
    const canvas = document.createElement('canvas');
    const zoom = 2;
    canvas.width = Math.ceil((right - left) * zoom); canvas.height = Math.ceil((bottom - top) * zoom);
    const ctx = canvas.getContext('2d');ctx.fillStyle = CREAM;ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(zoom, zoom);ctx.translate(-left, -top);
    this.thread(ctx, true);
    for (const b of all) drawButton(ctx, b, true);
    const blob = await new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('PNG could not be created.')), 'image/png'));
    return blob;
  }
}
