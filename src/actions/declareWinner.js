// Make this ball the winner. Fires the "A ball wins" event, so a separate rule can decide what a
// win looks like (end screen, explode the others, ...). {winner} shows the winner's name.
export default {
  id: 'declareWinner',
  label: 'Declare winner',
  perBall: true,
  params: {
    onlyFirst: { type: 'bool', label: 'Only the first winner counts', noRandom: true, default: true },
  },
  run(p, { sim, ball }) {
    if (sim.winner && p.onlyFirst) return;
    if (sim.winner === ball) return;
    sim.winner = ball;
    sim.emit({ type: 'win', ball });
  },
};
