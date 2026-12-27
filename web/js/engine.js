// Stockfish 17.1 lite (un hilo, WebAssembly) dentro de un Web Worker.
// Corre en el navegador del jugador: el hosting solo entrega los archivos.
// Los parámetros copian a la app Android (StockfishEngine / MoveReviewer).

const ENGINE_URL = 'engine/stockfish-17.1-lite-single-03e3232.js';

// Niveles 1-5 como en la app: Skill Level y tiempo por jugada.
const SKILL_BY_LEVEL = { 1: 0, 2: 3, 3: 8, 4: 14, 5: 20 };
const TIME_BY_LEVEL  = { 1: 100, 2: 300, 3: 800, 4: 1500, 5: 3000 };

// Análisis determinista: un hilo, hash limpio por jugada y límite de nodos.
export const ANALYSIS_DEPTH = 16;
export const ANALYSIS_NODES = 1500000;
const MATE_CP = 30000;

export class Engine {
  constructor() {
    this.worker = null;
    this.listeners = new Set();
    this.queue = Promise.resolve();   // una orden a la vez
    this.name = '';
  }

  /** Carga el motor. Devuelve el nombre que informa (p. ej. "Stockfish 17.1 Lite"). */
  async init() {
    this.worker = new Worker(ENGINE_URL);
    this.worker.onmessage = (e) => {
      const line = typeof e.data === 'string' ? e.data : String(e.data);
      for (const fn of [...this.listeners]) fn(line);
    };
    let timer;
    const failed = new Promise((_, reject) => {
      this.worker.onerror = (e) => reject(new Error(e.message || 'error al iniciar el motor'));
      timer = setTimeout(() => reject(new Error('el motor no respondió a tiempo')), 30000);
    });
    try {
      await Promise.race([failed, this.#sendAndWait('uci', (l) => l === 'uciok', (l) => {
        if (l.startsWith('id name ')) this.name = l.slice(8);
      })]);
    } finally {
      clearTimeout(timer);
      failed.catch(() => {});
    }
    this.#send('setoption name Threads value 1');
    this.#send('setoption name Hash value 32');
    await this.#ready();
    return this.name;
  }

  /** Jugada de la CPU (UCI, p. ej. "e2e4") para el nivel 1-5. */
  bestMove(fen, level) {
    return this.#exclusive(async () => {
      const skill = SKILL_BY_LEVEL[level] ?? 8;
      const time  = TIME_BY_LEVEL[level] ?? 800;
      this.#send('setoption name UCI_LimitStrength value false');
      this.#send(`setoption name Skill Level value ${skill}`);
      this.#send('setoption name MultiPV value 1');
      this.#send('ucinewgame');
      await this.#ready();
      this.#send(`position fen ${fen}`);
      const line = await this.#sendAndWait(`go movetime ${time}`, (l) => l.startsWith('bestmove'));
      const mv = line.split(/\s+/)[1];
      return mv && mv !== '(none)' ? mv : null;
    });
  }

  /**
   * Líneas del motor para la posición `fen` (desde el bando que mueve).
   * searchMoves limita la búsqueda a esas jugadas (para evaluar la jugada hecha).
   * @returns [{ cp, mate, pv: [uci...] }] ordenadas por multipv
   */
  analyze(fen, { multiPv = 2, searchMoves = null } = {}) {
    return this.#exclusive(async () => {
      this.#send('setoption name UCI_LimitStrength value false');
      this.#send('setoption name Skill Level value 20');
      this.#send(`setoption name MultiPV value ${multiPv}`);
      this.#send('setoption name Clear Hash');   // hash limpio = misma nota siempre
      this.#send('ucinewgame');
      await this.#ready();
      this.#send(`position fen ${fen}`);
      const lines = [];
      let go = `go depth ${ANALYSIS_DEPTH} nodes ${ANALYSIS_NODES}`;
      if (searchMoves && searchMoves.length) go += ` searchmoves ${searchMoves.join(' ')}`;
      await this.#sendAndWait(go, (l) => l.startsWith('bestmove'), (l) => {
        if (!l.startsWith('info ') || !l.includes(' pv ')) return;
        const k = Number(tok(l, 'multipv') ?? 1);
        const mate = tok(l, 'score mate');
        const cp = tok(l, 'score cp');
        if (mate == null && cp == null) return;
        if (l.includes('lowerbound') || l.includes('upperbound')) return;
        const m = mate != null ? Number(mate) : null;
        lines[k - 1] = {
          cp: m != null ? Math.sign(m) * (MATE_CP - Math.abs(m)) : Number(cp),
          mate: m,
          pv: l.slice(l.indexOf(' pv ') + 4).trim().split(/\s+/),
        };
      });
      return lines.filter(Boolean);
    });
  }

  // ── internos ───────────────────────────────────────────────────────
  #send(cmd) { this.worker.postMessage(cmd); }

  #sendAndWait(cmd, isDone, onLine = null) {
    return new Promise((resolve) => {
      const fn = (l) => {
        if (onLine) onLine(l);
        if (isDone(l)) { this.listeners.delete(fn); resolve(l); }
      };
      this.listeners.add(fn);
      this.#send(cmd);
    });
  }

  #ready() { return this.#sendAndWait('isready', (l) => l === 'readyok'); }

  #exclusive(job) {
    const run = this.queue.then(job, job);
    this.queue = run.catch(() => {});
    return run;
  }
}

/** Valor que sigue a `token` en una línea UCI: tok("info score cp 35", "score cp") → "35" */
function tok(line, token) {
  const parts = line.split(/\s+/);
  const t = token.split(' ');
  for (let i = 0; i + t.length < parts.length; i++) {
    if (t.every((x, j) => parts[i + j] === x)) return parts[i + t.length];
  }
  return null;
}
