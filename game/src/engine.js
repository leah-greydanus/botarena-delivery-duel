// BotArena engine: sealed-bid delivery orders, fully deterministic.
// Rules: 30 orders, size 1-5 capacity units, price ceiling 8-28 points.
// Each bot starts each playing with 24 capacity. Valid bid: integer,
// above cost (3 points per capacity unit), at most the ceiling, and the
// bot must have enough capacity left. Lowest valid bid wins; ties go to
// seat A (fixed seat priority, shown in the UI). Winner spends capacity
// and earns bid minus cost. The same order sequence is played twice with
// seats swapped and capacity reset. Higher combined total wins.

export function makeSeededRng(seed) {
  let s = (seed >>> 0) || 1;
  return function nextRandom() {
    s |= 0; s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateOrderSequence(seed) {
  const rng = makeSeededRng(seed);
  const orders = [];
  for (let i = 0; i < 30; i++) {
    orders.push({
      index: i + 1,
      size: 1 + Math.floor(rng() * 5),
      ceiling: 8 + Math.floor(rng() * 21),
    });
  }
  return orders;
}

export function orderCost(order) { return 3 * order.size; }

export function isValidBid(bid, order, capacityLeft) {
  return Number.isInteger(bid) && bid > orderCost(order)
    && bid <= order.ceiling && capacityLeft >= order.size;
}

// Bot interface: a function receiving visible state and returning an
// integer bid, or null to pass.
// state = { order, capacityLeft, ordersLeft, seat, score, opponentScore }
function bidWithMargin(marginPerUnit, reserve) {
  return function strategy(state) {
    const { order, capacityLeft, ordersLeft } = state;
    if (capacityLeft < order.size) return null;
    if (reserve && capacityLeft - order.size < reserve && ordersLeft > 6) return null;
    const bid = Math.ceil(orderCost(order) + marginPerUnit * order.size);
    return bid <= order.ceiling ? Math.max(bid, orderCost(order) + 1) : null;
  };
}

export const REFERENCE_BOTS = [
  { id: 'sprint-v1', name: 'Sprint v1', blurb: 'Thin margin, grabs almost everything.',
    decide: bidWithMargin(0.6, 0) },
  { id: 'sprint-v2', name: 'Sprint v2', blurb: 'Sprint tuned: skips low-ceiling orders, keeps reserve.',
    decide: function sprintV2(state) {
      const { order, capacityLeft, ordersLeft } = state;
      if (capacityLeft < order.size) return null;
      const headroom = order.ceiling - orderCost(order);
      if (headroom < 3 && ordersLeft > 8) return null;
      if (capacityLeft - order.size < 4 && ordersLeft > 5 && headroom < 6) return null;
      const bid = Math.ceil(orderCost(order) + Math.max(1, headroom * 0.35));
      return bid <= order.ceiling ? bid : null;
    } },
  { id: 'marge', name: 'Marge', blurb: 'Steady margin hunter, passes thin orders.',
    decide: bidWithMargin(2.2, 0) },
  { id: 'taktik', name: 'Taktik', blurb: 'Capacity-aware: saves room for big ceilings.',
    decide: function taktik(state) {
      const { order, capacityLeft, ordersLeft } = state;
      if (capacityLeft < order.size) return null;
      const headroom = order.ceiling - orderCost(order);
      if (ordersLeft > 10 && headroom < 5) return null;
      const bid = Math.ceil(orderCost(order) + Math.max(1, headroom * 0.55));
      return bid <= order.ceiling ? bid : null;
    } },
  { id: 'zufall-fix', name: 'Zufall-fix', blurb: 'Deterministic pseudo-random bids from order data.',
    decide: function zufallFix(state) {
      const { order, capacityLeft } = state;
      if (capacityLeft < order.size) return null;
      const rng = makeSeededRng(order.index * 7919 + order.size * 104729 + order.ceiling * 1299709);
      const bid = orderCost(order) + 1 + Math.floor(rng() * Math.max(1, order.ceiling - orderCost(order)));
      return bid <= order.ceiling ? bid : null;
    } },
];

export function botById(id) { return REFERENCE_BOTS.find((b) => b.id === id); }

function playSequence(orders, seatABot, seatBBot, playing) {
  const capacity = { A: 24, B: 24 };
  const score = { A: 0, B: 0 };
  const rows = [];
  for (const order of orders) {
    const mkState = (seat) => ({
      order, capacityLeft: capacity[seat],
      ordersLeft: orders.length - order.index, seat,
      score: score[seat], opponentScore: score[seat === 'A' ? 'B' : 'A'],
    });
    const bidA = seatABot.decide(mkState('A'));
    const bidB = seatBBot.decide(mkState('B'));
    const validA = isValidBid(bidA, order, capacity.A);
    const validB = isValidBid(bidB, order, capacity.B);
    let winnerSeat = null; let why;
    if (validA && validB) {
      if (bidA < bidB) { winnerSeat = 'A'; why = 'lower bid'; }
      else if (bidB < bidA) { winnerSeat = 'B'; why = 'lower bid'; }
      else { winnerSeat = 'A'; why = 'tie, seat A priority'; }
    } else if (validA) { winnerSeat = 'A'; why = 'only valid bid'; }
    else if (validB) { winnerSeat = 'B'; why = 'only valid bid'; }
    else { why = 'no valid bid, order unfilled'; }
    let profit = 0;
    if (winnerSeat) {
      const winBid = winnerSeat === 'A' ? bidA : bidB;
      profit = winBid - orderCost(order);
      capacity[winnerSeat] -= order.size;
      score[winnerSeat] += profit;
    }
    rows.push({
      playing, index: order.index, size: order.size, ceiling: order.ceiling,
      cost: orderCost(order),
      botA: seatABot.name, botB: seatBBot.name,
      bidA: bidA ?? null, bidB: bidB ?? null, validA, validB,
      winnerSeat, winner: winnerSeat === 'A' ? seatABot.name : winnerSeat === 'B' ? seatBBot.name : null,
      why, profit, capacityA: capacity.A, capacityB: capacity.B,
      scoreA: score.A, scoreB: score.B,
    });
  }
  return { rows, score };
}

export function runDuel(botAId, botBId, seed) {
  const botA = botById(botAId); const botB = botById(botBId);
  const orders = generateOrderSequence(seed);
  const first = playSequence(orders, botA, botB, 1);
  const second = playSequence(orders, botB, botA, 2); // seats swapped
  const totalA = first.score.A + second.score.B;
  const totalB = first.score.B + second.score.A;
  const log = {
    game: 'BotArena Delivery Duel', seed, botA: botA.name, botB: botB.name,
    tiePriority: 'seat A', orders,
    playings: [first.rows, second.rows],
    totals: { [botA.name]: totalA, [botB.name]: totalB },
    winner: totalA === totalB ? 'Draw' : (totalA > totalB ? botA.name : botB.name),
  };
  log.hash = hashDuelLog(log);
  return log;
}

export function hashDuelLog(log) {
  const text = JSON.stringify([log.seed, log.botA, log.botB, log.playings, log.totals]);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function runLeaderboard(seeds = [42, 7, 2026]) {
  const table = new Map(REFERENCE_BOTS.map((b) => [b.name,
    { name: b.name, wins: 0, draws: 0, losses: 0, points: 0, scoreSum: 0, matches: 0 }]));
  for (const a of REFERENCE_BOTS) for (const b of REFERENCE_BOTS) {
    if (a.id === b.id) continue;
    for (const seed of seeds) {
      const duel = runDuel(a.id, b.id, seed);
      const ta = table.get(a.name); const tb = table.get(b.name);
      ta.matches++; tb.matches++;
      ta.scoreSum += duel.totals[a.name]; tb.scoreSum += duel.totals[b.name];
      if (duel.winner === 'Draw') { ta.draws++; tb.draws++; ta.points++; tb.points++; }
      else if (duel.winner === a.name) { ta.wins++; tb.losses++; ta.points += 3; }
      else { tb.wins++; ta.losses++; tb.points += 3; }
    }
  }
  return [...table.values()]
    .map((r) => ({ ...r, avgScore: (r.scoreSum / r.matches).toFixed(1) }))
    .sort((x, y) => y.points - x.points || y.avgScore - x.avgScore);
}

export function compareVersions(oldId, newId, opponentIds, seeds = [42, 7, 2026]) {
  const rows = [];
  for (const oppId of opponentIds) for (const seed of seeds) {
    const before = runDuel(oldId, oppId, seed);
    const after = runDuel(newId, oppId, seed);
    const flat = (d) => d.playings.flat();
    const changed = flat(after).filter((row, i) => {
      const prev = flat(before)[i];
      return row.winner !== prev.winner || row.profit !== prev.profit;
    }).length;
    rows.push({
      opponent: botById(oppId).name, seed,
      oldScore: before.totals[botById(oldId).name],
      newScore: after.totals[botById(newId).name],
      diff: after.totals[botById(newId).name] - before.totals[botById(oldId).name],
      changedOrders: changed,
    });
  }
  return rows;
}
