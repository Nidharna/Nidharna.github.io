import { ButtonLetters, buttonSprite, PALETTE, normalizeWord } from './engine.js';
import { ButtonSounds } from './sound.js';
import { ButtonMemory } from './memory.js';

const $ = selector => document.querySelector(selector);
const status = $('#status');
const input = $('#word');
const error = $('#word-error');
export const artwork = new ButtonLetters($('#artwork'));
const announce = message => { status.textContent = message; };
export const sounds = new ButtonSounds();
export const memory = new ButtonMemory(artwork, sounds, announce);
artwork.onInteraction = (kind, options) => sounds.play(kind, options);

$('#sound').addEventListener('click', async event => {
  const button = event.currentTarget;
  button.disabled = true;
  const enabled = await sounds.setEnabled(!sounds.enabled);
  button.disabled = false;
  button.setAttribute('aria-pressed', String(enabled));
  button.setAttribute('aria-label', enabled ? 'Mute sound' : 'Enable sound');
  button.title = enabled ? 'Mute sound' : 'Enable sound — starts muted';
  announce(enabled ? 'Sound on. Short, quiet button sounds only.' : 'Sound off.');
  if (enabled) sounds.play('click');
});
document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (button && !button.matches('#sound, #shake, [data-motion]')) sounds.play('click');
});

function select(group, attribute, value) {
  document.querySelectorAll(`${group} [${attribute}]`).forEach(button => button.setAttribute('aria-pressed', String(button.getAttribute(attribute) === value)));
}

function preview(canvas, shape, colour, material, radius = 38) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const size = radius * 160 / 53;
  ctx.save();ctx.translate(canvas.width / 2, canvas.height * .46);ctx.rotate(-.12);
  ctx.drawImage(buttonSprite(shape, colour, material), -size / 2, -size * 75 / 160, size, size);ctx.restore();
}

document.querySelectorAll('[data-shape]').forEach((button, i) => {
  preview(button.querySelector('canvas'), button.dataset.shape, PALETTE[[0, 0, 1, 2][i]], 'glossy');
  button.addEventListener('click', () => {
    artwork.customize('shape', button.dataset.shape);
    select('#shapes', 'data-shape', button.dataset.shape);
    announce(`${button.getAttribute('aria-label')} buttons selected.`);
  });
});
document.querySelectorAll('[data-material]').forEach((button, i) => {
  preview(button.querySelector('canvas'), 'round', PALETTE[[0, 1, 0, 0][i]], button.dataset.material);
  button.addEventListener('click', () => {
    artwork.customize('material', button.dataset.material);
    select('#materials', 'data-material', button.dataset.material);
    announce(`${button.getAttribute('aria-label')} material selected.`);
  });
});
document.querySelectorAll('[data-motion]').forEach(button => button.addEventListener('click', () => {
  artwork.selectMotion(button.dataset.motion);
  select('#motions', 'data-motion', button.dataset.motion);
  announce(`${button.textContent} motion selected. ${button.dataset.motion === 'sew' ? 'A thread is connecting the buttons.' : 'Move or tap the lettering to play.'}`);
}));
document.querySelectorAll('[data-colour]').forEach(button => button.addEventListener('click', () => {
  artwork.customize('colour', button.dataset.colour);
  select('#colours', 'data-colour', button.dataset.colour);
  announce(`${button.getAttribute('aria-label')} selected.`);
}));

$('#word-form').addEventListener('submit', event => {
  event.preventDefault();
  const text = normalizeWord(input.value);
  if (!text || !/[\p{L}\p{N}\p{P}\p{S}]/u.test(text)) {
    error.textContent = 'Type a word or short phrase first.';
    input.setAttribute('aria-invalid', 'true');input.focus();return;
  }
  if (!artwork.generate(text)) {
    error.textContent = 'Try a word with visible letters or numbers.';
    input.setAttribute('aria-invalid', 'true');return;
  }
  error.textContent = '';input.removeAttribute('aria-invalid');
  input.value = text;
  $('#memory-word').value = text;
  $('#memory-word-error').textContent = ''; $('#memory-word').removeAttribute('aria-invalid');
  announce(`Your word ${text} is made from ${artwork.buttons.length} buttons.`);
  if (matchMedia('(max-width: 600px)').matches) input.blur();
});
input.addEventListener('input', () => { error.textContent = '';input.removeAttribute('aria-invalid'); });

$('#shake').addEventListener('click', event => {
  artwork.scatter(1.2);
  const button = event.currentTarget;
  button.classList.remove('is-shaking');
  requestAnimationFrame(() => button.classList.add('is-shaking'));
  announce(artwork.paused ? 'Animation is paused. Resume to shake your lettering.' : 'The buttons scatter and come back together.');
});
$('#shake').addEventListener('animationend', event => event.currentTarget.classList.remove('is-shaking'));
$('#pause').addEventListener('click', event => {
  artwork.setPaused(!artwork.paused);
  event.currentTarget.setAttribute('aria-pressed', String(artwork.paused));
  event.currentTarget.setAttribute('aria-label', artwork.paused ? 'Resume animation' : 'Pause animation');
  event.currentTarget.title = artwork.paused ? 'Resume animation' : 'Pause animation';
  announce(artwork.paused ? 'Animation paused.' : 'Animation resumed.');
});

$('#reset').addEventListener('click', () => {
  artwork.shape = 'round';artwork.material = 'glossy';artwork.colour = 'mix';artwork.motion = 'wiggle';
  artwork.handmade = true;
  artwork.seed = 45;artwork.setPaused(false);
  artwork.spacing = 0; memory.spacing = 0; memory.syncControls();
  artwork.generate('dream');
  select('#shapes', 'data-shape', 'round');select('#materials', 'data-material', 'glossy');
  select('#motions', 'data-motion', 'wiggle');select('#colours', 'data-colour', 'mix');
  input.value = '';error.textContent = '';input.removeAttribute('aria-invalid');
  $('#memory-word').value = 'dream';
  $('#pause').setAttribute('aria-pressed', 'false');$('#pause').setAttribute('aria-label', 'Pause animation');$('#pause').title = 'Pause animation';
  announce('Back to dream. Shape, material, colour, and motion reset.');
});

$('#save').addEventListener('click', async event => {
  const button = event.currentTarget;
  button.disabled = true;button.setAttribute('aria-busy', 'true');
  try {
    const blob = await artwork.exportPNG();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');link.href = url;
    link.download = `button-letters-${artwork.word.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 32) || 'design'}.png`;
    document.body.append(link);link.click();link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    announce('Your artwork has been saved as a PNG, without the interface.');
  } catch (e) { announce('The artwork could not be saved. Please try again.'); }
  finally { button.disabled = false;button.removeAttribute('aria-busy'); }
});

document.querySelectorAll('.edge-button').forEach(canvas => preview(canvas, 'round', PALETTE[0], 'glossy', canvas.width * .34));

// Wait for the actual lettering face: no fallback-font silhouette or later layout jump.
async function start() {
  try { await document.fonts.load('700 180px Montreal'); }
  catch { announce('Using your browser’s display font. All controls are available.'); }
  artwork.generate('dream', true);
  memory.thumbnails();
}
start();
