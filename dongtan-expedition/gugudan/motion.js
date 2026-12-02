"use strict";

const GugudanMotion = (() => {
  const LANE_POSITIONS = [-.49, .49];
  const LANE_MOVE_MS = 150;
  const CONFIRM_DELAY_MS = 360;

  function progress(gate, elapsed) {
    return Math.max(0, Math.min(1, (elapsed - gate.startsAt) / (gate.endsAt - gate.startsAt)));
  }

  function position(run, elapsed) {
    const destination = LANE_POSITIONS[run.destination];
    if (!run.movement) return destination;
    const moved = Math.max(0, Math.min(1, (elapsed - run.movement.at) / LANE_MOVE_MS));
    const ease = moved * moved * (3 - 2 * moved);
    return run.movement.from + (destination - run.movement.from) * ease;
  }

  function laneAt(run, elapsed) {
    return position(run, elapsed) < 0 ? 0 : 1;
  }

  function move(run, lane, elapsed) {
    if (run.outcome || lane === run.destination || (lane !== 0 && lane !== 1)) return false;
    run.movement = { from: position(run, elapsed), at: elapsed };
    run.destination = lane;
    return true;
  }

  function canConfirm(run, elapsed) {
    return !!run && !run.outcome && run.gate && elapsed >= run.gate.startsAt + CONFIRM_DELAY_MS && elapsed < run.gate.endsAt;
  }

  return { LANE_MOVE_MS, CONFIRM_DELAY_MS, progress, position, laneAt, move, canConfirm };
})();

if (typeof module !== "undefined") module.exports = GugudanMotion;
