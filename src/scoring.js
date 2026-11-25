// Classic Wizard scoring, per specs/wizard-scorecard.allium (rule ScoreRound).
//
// A correct bid scores 20 + 10 per bid level. A missed bid loses 10 points
// per trick of overage or shortfall.

/**
 * Score one player's round.
 * @param {number} bid - The player's bid for the round.
 * @param {number} tricksTaken - Tricks the player actually won.
 * @returns {number} Points earned (may be negative).
 */
export function roundScore(bid, tricksTaken) {
  return tricksTaken === bid
    ? 20 + bid * 10
    : -10 * Math.abs(tricksTaken - bid);
}
