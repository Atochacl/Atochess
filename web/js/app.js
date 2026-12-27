// Atochess · prueba web: partida contra Stockfish y análisis de jugadas,
// todo dentro del navegador.
import { Chess } from '../vendor/chess.js';
import { Engine } from './engine.js';
import { review, CLASSES } from './review.js';

const $ = (id) => document.getElementById(id);
const FILES = 'abcdefgh';
const ES = { K: 'R', Q: 'D', R: 'T', B: 'A', N: 'C' };   // notación en español
const toEs = (san) => san.replace(/[KQRBN]/g, (c) => ES[c]);

const engine = new Engine();
let engineReady = false;
let game = new Chess();
let playerColor = 'w';
let selected = null;          // casilla elegida
let cpuThinking = false;
let analyzing = false;
let analyzedPly = null;       // índice de la jugada analizada (en el historial)
const squares = {};           // 'e4' → elemento

// ── tablero ──────────────────────────────────────────────────────────
function buildBoard() {
  const board = $('board');
  board.innerHTML = '';
  const flip = playerColor === 'b';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const file = flip ? 7 - c : c;
      const rank = flip ? r + 1 : 8 - r;
      const sq = FILES[file] + rank;
      const el = document.createElement('div');
      el.className = 'sq ' + ((file + rank) % 2 === 1 ? 'd' : 'l');   // a1 oscura, h1 clara
      el.dataset.sq = sq;
      if (c === 0) el.insertAdjacentHTML('beforeend', `<span class="coord r">${rank}</span>`);
      if (r === 7) el.insertAdjacentHTML('beforeend', `<span class="coord f">${FILES[file]}</span>`);
      el.addEventListener('click', () => onSquare(sq));
      board.appendChild(el);
      squares[sq] = el;
    }
  }
}

function render() {
  const hist = game.history({ verbose: true });
  const last = hist[hist.length - 1];
  const targets = selected ? game.moves({ square: selected, verbose: true }) : [];
  let checkSq = null;
  if (game.inCheck()) {
    checkSq = game.findPiece({ type: 'k', color: game.turn() })[0];
  }
  for (const [sq, el] of Object.entries(squares)) {
    const p = game.get(sq);
    let img = el.querySelector('img');
    if (p) {
      const src = `img/pieces/${p.color}${p.type.toUpperCase()}.png`;
      if (!img) { img = document.createElement('img'); img.alt = ''; el.prepend(img); }
      if (img.getAttribute('src') !== src) img.setAttribute('src', src);
    } else if (img) img.remove();
    const t = targets.find((m) => m.to === sq);
    el.classList.toggle('sel', sq === selected);
    el.classList.toggle('last', !!last && (sq === last.from || sq === last.to));
    el.classList.toggle('check', sq === checkSq);
    el.classList.toggle('dot', !!t && !t.captured);
    el.classList.toggle('cap', !!t && !!t.captured);
  }
  renderBars();
  renderMoves();
  updateButtons();
}

function renderBars() {
  const myTurn = game.turn() === playerColor && !game.isGameOver();
  $('barBottom').classList.toggle('turn', myTurn);
  $('barTop').classList.toggle('turn', !myTurn && !game.isGameOver());
  $('nameBottom').textContent = 'Tú (' + (playerColor === 'w' ? 'blancas' : 'negras') + ')';
  $('thinking').hidden = !cpuThinking;
  $('status').textContent = statusText();
}

function statusText() {
  if (game.isCheckmate()) return game.turn() === playerColor ? 'Jaque mate: gana la CPU' : '¡Jaque mate! Ganaste';
  if (game.isStalemate()) return 'Tablas por ahogado';
  if (game.isThreefoldRepetition()) return 'Tablas por triple repetición';
  if (game.isInsufficientMaterial()) return 'Tablas por material insuficiente';
  if (game.isDrawByFiftyMoves()) return 'Tablas por la regla de 50 jugadas';
  if (game.inCheck()) return '¡Jaque!';
  if (!engineReady) return 'cargando motor…';
  return '';
}

function renderMoves() {
  const list = $('moves');
  list.innerHTML = '';
  game.history({ verbose: true }).forEach((m, i) => {
    let li = list.lastElementChild;
    if (i % 2 === 0) {
      li = document.createElement('li');
      li.innerHTML = `<span class="n">${i / 2 + 1}.</span>`;
      list.appendChild(li);
    }
    const b = document.createElement('button');
    b.textContent = toEs(m.san);
    b.classList.toggle('on', i === analyzedPly);
    b.addEventListener('click', () => analyzePly(i));
    li.appendChild(b);
  });
}

function updateButtons() {
  const n = game.history().length;
  $('btnUndo').disabled = cpuThinking || n === 0;
  $('btnAnalyze').disabled = !engineReady || analyzing || n === 0;
  $('btnAnalyze').textContent = analyzing ? 'Analizando…' : '🔍 Analizar';
}

// ── jugar ────────────────────────────────────────────────────────────
function onSquare(sq) {
  if (cpuThinking || game.isGameOver() || game.turn() !== playerColor) return;
  if (selected) {
    const options = game.moves({ square: selected, verbose: true }).filter((m) => m.to === sq);
    if (options.length) {
      if (options.some((m) => m.promotion)) return choosePromotion(selected, sq);
      return playMove({ from: selected, to: sq });
    }
  }
  const p = game.get(sq);
  selected = p && p.color === playerColor && sq !== selected ? sq : null;
  render();
}

function choosePromotion(from, to) {
  const box = $('promo');
  box.innerHTML = '';
  for (const t of ['q', 'r', 'b', 'n']) {
    const b = document.createElement('button');
    b.innerHTML = `<img src="img/pieces/${playerColor}${t.toUpperCase()}.png" alt="">`;
    b.addEventListener('click', () => { box.hidden = true; playMove({ from, to, promotion: t }); });
    box.appendChild(b);
  }
  box.hidden = false;
}

function playMove(mv) {
  selected = null;
  game.move(mv);
  hideAnalysis();
  render();
  if (!game.isGameOver()) cpuMove();
}

async function cpuMove() {
  if (!engineReady) { setTimeout(cpuMove, 300); return; }
  cpuThinking = true; render();
  const fen = game.fen();
  const uci = await engine.bestMove(fen, Number($('level').value));
  cpuThinking = false;
  if (game.fen() !== fen) { render(); return; }      // se reinició la partida mientras pensaba
  if (uci) game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  render();
}

function newGame() {
  if (cpuThinking) return;
  game = new Chess();
  playerColor = $('color').value;
  selected = null;
  hideAnalysis();
  buildBoard();
  render();
  if (playerColor === 'b') cpuMove();
}

function undo() {
  if (cpuThinking || !game.history().length) return;
  game.undo();                                        // vuelve al turno del jugador
  if (game.turn() !== playerColor && game.history().length) game.undo();
  selected = null;
  hideAnalysis();
  render();
  if (game.turn() !== playerColor) cpuMove();         // jugaba con negras y no queda nada
}

// ── análisis ─────────────────────────────────────────────────────────
function hideAnalysis() { $('analysis').hidden = true; analyzedPly = null; }

async function analyzePly(i) {
  if (!engineReady || analyzing) return;
  const m = game.history({ verbose: true })[i];
  if (!m) return;
  analyzing = true; analyzedPly = i; render();
  const panel = $('analysis');
  panel.hidden = false;
  panel.innerHTML = `<p class="an-text">Analizando ${moveLabel(i, m)}…</p>`;

  const before = new Chess(m.before);
  const uci = m.from + m.to + (m.promotion || '');
  const lines = await engine.analyze(m.before, { multiPv: 2 });
  let playedLine = null;
  if (!lines.some((l) => l.pv[0] === uci)) {
    playedLine = (await engine.analyze(m.before, { multiPv: 1, searchMoves: [uci] }))[0] ?? null;
  }
  const res = review(lines, playedLine, {
    uci, legalCount: before.moves().length, fullMove: before.moveNumber(), isPawn: m.piece === 'p',
  });
  analyzing = false;
  if (analyzedPly !== i) { render(); return; }
  panel.innerHTML = res ? analysisHtml(i, m, res, before) : '<p class="an-text">No se pudo analizar esta jugada.</p>';
  render();
}

function analysisHtml(i, m, r, before) {
  const c = CLASSES[r.cls];
  const sign = m.color === 'w' ? 1 : -1;                // evaluación mostrada desde blancas
  const evalTxt = fmtEval(r.played, sign);
  const bestSan = uciToSan(before, r.best.pv[0]);
  const bestPart = r.isBest ? 'Mejor jugada ✓' : `Mejor: ${bestSan}`;
  let text = '';
  if (r.cls === 'FORCED') text = 'Era la única jugada legal.';
  else if (r.isBest) text = 'Es la jugada que elige el motor.';
  else text = `Mejor era ${bestSan} (evaluación ${fmtEval(r.best, sign)} para blancas).`;
  if (r.allowsMate) text += ' Permite un mate forzado.';
  else if (r.missedMate) text += ' Dejó pasar un mate.';
  const line = pvToSan(before, r.played.pv, 6);
  return `
    <div class="an-head">
      <span class="mv">${moveLabel(i, m)}</span>
      <span class="chip" style="background:${c.color}">${r.accuracy}% ${c.label}</span>
    </div>
    <p class="an-stats">Evaluación ${evalTxt} · ${bestPart}</p>
    <p class="an-text">${text}</p>
    ${line ? `<p class="an-text">Línea probable: ${line}</p>` : ''}`;
}

function moveLabel(i, m) {
  const n = Math.floor(i / 2) + 1;
  return `${n}.${m.color === 'b' ? '..' : ''} ${toEs(m.san)}`;
}

function fmtEval(l, sign) {
  if (l.mate != null) return `#${l.mate * sign > 0 ? '' : '-'}${Math.abs(l.mate)}`;
  const v = (l.cp * sign) / 100;
  return (v > 0 ? '+' : '') + v.toFixed(1);
}

function uciToSan(chess, uci) {
  try {
    const c = new Chess(chess.fen());
    return toEs(c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san);
  } catch { return uci; }
}

function pvToSan(chess, pv, max) {
  const c = new Chess(chess.fen());
  const out = [];
  for (const uci of pv.slice(0, max)) {
    let mv;
    try { mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { break; }
    const n = c.moveNumber() - (mv.color === 'b' ? 1 : 0);
    out.push(mv.color === 'w' ? `${n}. ${toEs(mv.san)}` : (out.length ? toEs(mv.san) : `${n}... ${toEs(mv.san)}`));
  }
  return out.join(' ');
}

// ── inicio ───────────────────────────────────────────────────────────
$('btnNew').addEventListener('click', newGame);
$('btnUndo').addEventListener('click', undo);
$('btnAnalyze').addEventListener('click', () => {
  const n = game.history().length;
  if (n) analyzePly(n - 1);
});
$('color').addEventListener('change', newGame);

buildBoard();
render();
setTimeout(() => $('splash').classList.add('out'), 1500);

engine.init().then((name) => {
  engineReady = true;
  $('engineInfo').textContent = `Motor listo: ${name}, ejecutándose en tu navegador.`;
  render();
}).catch((e) => {
  $('engineInfo').textContent = 'No se pudo cargar Stockfish en este navegador: ' + e.message;
});
