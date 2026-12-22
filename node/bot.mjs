// Batam Momentum — live paper-trading bot for predicted.gg (crypto).
//
// Strategy: low-variance trend following sized for MPPM(gamma=10), which
// punishes variance hard. Total crypto exposure is capped at 30% of equity,
// split across BTC/ETH/SOL. Each symbol's target weight scales with the
// sign and strength of its fast/slow EMA spread sampled from Coinbase's
// public ticker; the bot rebalances only when drift exceeds a band, so it
// trades a handful of times per day instead of churning.
//
// Every race order is tagged client_order_id = mf1.<commit8>.<n> as the
// bounty requires. The API key comes from CT_API_KEY and is never committed.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const API = process.env.PREDICTED_API_URL ?? 'https://api.predicted.gg';
const KEY = process.env.CT_API_KEY;
const COMMIT8 = process.env.COMMIT8 ?? 'devlocal';
const STATE_FILE = process.env.BOT_STATE ?? new URL('./state.json', import.meta.url).pathname;
const TICK_MS = Number(process.env.TICK_MS ?? 15 * 60 * 1000);

const SYMBOLS = [
  { symbol: 'BTC-USD', coinbase: 'BTC-USD', cap: 0.15 },
  { symbol: 'ETH-USD', coinbase: 'ETH-USD', cap: 0.09 },
  { symbol: 'SOL-USD', coinbase: 'SOL-USD', cap: 0.06 },
];
const MAX_EXPOSURE = 0.3;
const DRIFT_BAND = 0.0004; // rebalance when weight is off target by >0.04% of equity
const MIN_NOTIONAL = 100;

if (!KEY) {
  console.error('CT_API_KEY is required');
  process.exit(1);
}

function loadState() {
  if (existsSync(STATE_FILE)) {
    try {
      return JSON.parse(readFileSync(STATE_FILE, 'utf8'));
    } catch {
      /* fall through to fresh state */
    }
  }
  return { counter: 0, emas: {} };
}

function saveState(state) {
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

async function api(path, options = {}) {
  const res = await fetch(API + path, {
    ...options,
    headers: {
      Authorization: `Bearer ${KEY}`,
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`${path} -> ${res.status} ${JSON.stringify(body).slice(0, 200)}`);
  }
  return body;
}

async function quote(coinbasePair) {
  const res = await fetch(`https://api.exchange.coinbase.com/products/${coinbasePair}/ticker`, {
    headers: { 'User-Agent': 'batam-momentum-bot' },
  });
  if (!res.ok) throw new Error(`coinbase ${coinbasePair} -> ${res.status}`);
  const body = await res.json();
  return Number(body.price);
}

function updateEma(state, symbol, price) {
  const e = state.emas[symbol] ?? { fast: price, slow: price, samples: 0 };
  const kf = 2 / (6 + 1);
  const ks = 2 / (24 + 1);
  e.fast += kf * (price - e.fast);
  e.slow += ks * (price - e.slow);
  e.samples += 1;
  state.emas[symbol] = e;
  return e;
}

// Trend strength in [-1, 1]: EMA spread normalized by price, saturated.
function trendScore(ema, price) {
  const spread = (ema.fast - ema.slow) / price;
  return Math.max(-1, Math.min(1, spread * 120));
}

async function placeOrder(state, symbol, side, qty) {
  state.counter += 1;
  const clientOrderId = `mf1.${COMMIT8}.${state.counter}`;
  const order = {
    client_order_id: clientOrderId,
    symbol,
    asset_class: 'crypto',
    side,
    qty: qty.toFixed(6),
    type: 'market',
    time_in_force: 'gtc',
  };
  const resp = await api('/v1/orders', { method: 'POST', body: JSON.stringify(order) });
  console.log(new Date().toISOString(), clientOrderId, side, order.qty, symbol,
    'status', resp.order?.status, 'filled', resp.order?.filled_qty);
  saveState(state);
  return resp;
}

async function tick(state) {
  const account = await api('/v1/account');
  const equity = Number(account.equity ?? account.cash ?? 100000);
  const positions = await api('/v1/positions');
  const held = {};
  for (const p of positions.items ?? positions.positions ?? []) {
    held[p.symbol] = Number(p.qty ?? p.quantity ?? 0);
  }
  console.log(new Date().toISOString(), 'equity', equity.toFixed(2), 'held', held);

  let plannedExposure = 0;
  const plans = [];
  for (const cfg of SYMBOLS) {
    const price = await quote(cfg.coinbase);
    const ema = updateEma(state, cfg.symbol, price);
    const score = trendScore(ema, price);
    // Half weight in flat markets, full cap in a clear uptrend, near zero
    // in a downtrend. Never short: paper spot, variance control first.
    const targetWeight = cfg.cap * Math.max(0.05, 0.5 + 0.5 * score);
    plannedExposure += targetWeight;
    plans.push({ ...cfg, price, score, targetWeight });
  }
  if (plannedExposure > MAX_EXPOSURE) {
    const scale = MAX_EXPOSURE / plannedExposure;
    for (const plan of plans) plan.targetWeight *= scale;
  }

  for (const plan of plans) {
    const currentQty = held[plan.symbol] ?? 0;
    const currentValue = currentQty * plan.price;
    const targetValue = plan.targetWeight * equity;
    const delta = targetValue - currentValue;
    console.log(plan.symbol, 'price', plan.price, 'score', plan.score.toFixed(3),
      'target$', targetValue.toFixed(0), 'current$', currentValue.toFixed(0));
    if (Math.abs(delta) < Math.max(MIN_NOTIONAL, DRIFT_BAND * equity)) continue;
    const side = delta > 0 ? 'buy' : 'sell';
    const qty = Math.min(Math.abs(delta) / plan.price, side === 'sell' ? currentQty : Infinity);
    if (qty * plan.price < MIN_NOTIONAL) continue;
    await placeOrder(state, plan.symbol, side, qty);
  }
  saveState(state);
}

const state = loadState();
for (;;) {
  try {
    await tick(state);
  } catch (err) {
    console.error(new Date().toISOString(), 'tick failed:', err.message);
  }
  if (process.env.ONCE === '1') break;
  await new Promise((resolve) => setTimeout(resolve, TICK_MS));
}
