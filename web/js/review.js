// Clasificación de una jugada: misma fórmula que MoveReviewer.kt de la app
// (curva de % de ganar de Lichess y los mismos umbrales). En esta prueba no hay
// libro de aperturas ni motivos tácticos: solo la nota y la mejor alternativa.

const MATE_CP = 30000;

export const CLASSES = {
  FORCED:     { label: 'Forzada',      color: '#2E7D32', rank: 0 },
  BEST:       { label: 'Mejor jugada', color: '#2E7D32', rank: 2 },
  EXCELLENT:  { label: 'Excelente',    color: '#2E7D32', rank: 3 },
  GOOD:       { label: 'Buena',        color: '#1565C0', rank: 4 },
  INACCURACY: { label: 'Imprecisa',    color: '#EF6C00', rank: 5 },
  MISTAKE:    { label: 'Error',        color: '#C62828', rank: 6 },
  BLUNDER:    { label: 'Error grave',  color: '#7B1414', rank: 7 },
};

export function winPercent(cp) {
  const c = Math.max(-MATE_CP, Math.min(MATE_CP, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * c)) - 1);
}

export function accuracyFromDrop(drop) {
  return Math.max(0, Math.min(100, Math.round(103.1668 * Math.exp(-0.04354 * drop) - 3.1669)));
}

/**
 * @param lines      MultiPV de la posición anterior (puntuación desde quien mueve)
 * @param playedLine búsqueda restringida a la jugada hecha, si no estaba en lines
 * @param info       { uci, legalCount, fullMove, isPawn }
 */
export function review(lines, playedLine, info) {
  if (!lines.length) return null;
  const best = lines[0];
  const played = lines.find((l) => l.pv[0] === info.uci) ?? playedLine;
  if (!played) return null;

  const cpBest = best.cp, cpPlayed = played.cp;
  const mateBest = best.mate, matePlayed = played.mate;
  const drop = Math.max(0, winPercent(cpBest) - winPercent(cpPlayed));
  const isBest = best.pv[0] === info.uci;

  const hadMate = mateBest != null && mateBest > 0;
  const keepsMate = matePlayed != null && matePlayed > 0;
  const missedMate = hadMate && !keepsMate;
  const allowsMate = matePlayed != null && matePlayed < 0 && (mateBest == null || mateBest > 0);

  let cls =
    info.legalCount === 1 ? 'FORCED' :
    isBest ? 'BEST' :
    drop < 2 ? 'EXCELLENT' :
    drop < 5 ? 'GOOD' :
    drop < 10 ? 'INACCURACY' :
    drop < 20 ? 'MISTAKE' : 'BLUNDER';
  const forced = cls === 'FORCED';
  const r = (c) => CLASSES[c].rank;

  if (allowsMate && !forced) cls = 'BLUNDER';
  const cpLoss = mateBest == null && matePlayed == null ? cpBest - cpPlayed : 0;
  if (!forced && cpPlayed < 300) {
    if (cpLoss >= 300 && r(cls) < r('MISTAKE')) cls = 'MISTAKE';
    else if (cpLoss >= 150 && r(cls) < r('INACCURACY')) cls = 'INACCURACY';
  }
  if (missedMate && (mateBest ?? 99) <= 2 && r(cls) < r('INACCURACY') && !forced) cls = 'INACCURACY';
  if (info.fullMove <= 2 && info.isPawn && cls === 'INACCURACY' && !missedMate) cls = 'GOOD';

  let acc = accuracyFromDrop(drop);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  acc = { FORCED: 100, BEST: 100, EXCELLENT: clamp(acc, 90, 99), GOOD: clamp(acc, 78, 89),
          INACCURACY: clamp(acc, 60, 77), MISTAKE: clamp(acc, 35, 59), BLUNDER: Math.min(acc, 34) }[cls];

  return { cls, accuracy: acc, drop, best, played, isBest, missedMate, allowsMate };
}
