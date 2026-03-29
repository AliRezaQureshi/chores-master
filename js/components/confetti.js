// ============================================================
// Canvas confetti cannon — self-contained
// ============================================================

const COLORS = ["#7C3AED","#06B6D4","#F472B6","#FBBF24","#F1F5F9","#A78BFA","#67E8F9"];

let _particles = [];
let _animId    = null;
let _canvas    = null;
let _ctx       = null;

function setup() {
  _canvas = document.getElementById("confetti-canvas");
  if (!_canvas) return false;
  _ctx = _canvas.getContext("2d");
  resize();
  window.addEventListener("resize", resize);
  return true;
}

function resize() {
  if (!_canvas) return;
  _canvas.width  = window.innerWidth;
  _canvas.height = window.innerHeight;
}

function makeParticle(x, y) {
  const angle  = Math.random() * Math.PI * 2;
  const speed  = 4 + Math.random() * 8;
  return {
    x, y,
    vx:      Math.cos(angle) * speed,
    vy:      Math.sin(angle) * speed - 6,
    color:   COLORS[Math.floor(Math.random() * COLORS.length)],
    w:       6 + Math.random() * 8,
    h:       4 + Math.random() * 6,
    rot:     Math.random() * 360,
    rotV:    (Math.random() - 0.5) * 8,
    gravity: 0.25 + Math.random() * 0.15,
    alpha:   1,
    decay:   0.012 + Math.random() * 0.008
  };
}

function tick() {
  if (!_ctx || !_canvas) return;
  _ctx.clearRect(0, 0, _canvas.width, _canvas.height);

  _particles = _particles.filter(p => p.alpha > 0);

  for (const p of _particles) {
    p.vy  += p.gravity;
    p.x   += p.vx;
    p.y   += p.vy;
    p.rot += p.rotV;
    p.alpha -= p.decay;

    _ctx.save();
    _ctx.globalAlpha = Math.max(0, p.alpha);
    _ctx.translate(p.x, p.y);
    _ctx.rotate((p.rot * Math.PI) / 180);
    _ctx.fillStyle = p.color;
    _ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    _ctx.restore();
  }

  if (_particles.length > 0) {
    _animId = requestAnimationFrame(tick);
  } else {
    _ctx.clearRect(0, 0, _canvas.width, _canvas.height);
    _animId = null;
  }
}

/**
 * Fire confetti from a point (or center of screen if omitted)
 * @param {number} count  number of particles
 * @param {number} x      origin x (default: center)
 * @param {number} y      origin y (default: 40% from top)
 */
export function fireConfetti(count = 120, x, y) {
  if (!_canvas && !setup()) return;
  resize();
  const ox = x ?? _canvas.width  / 2;
  const oy = y ?? _canvas.height * 0.4;
  for (let i = 0; i < count; i++) _particles.push(makeParticle(ox, oy));
  if (!_animId) _animId = requestAnimationFrame(tick);
}

/** Stop and clear all confetti */
export function clearConfetti() {
  _particles = [];
  if (_animId) { cancelAnimationFrame(_animId); _animId = null; }
  if (_ctx && _canvas) _ctx.clearRect(0, 0, _canvas.width, _canvas.height);
}
