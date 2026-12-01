// The token radar's model: one snapshot of the protocol universe in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and may add
// pre-token protocols below the watchlist floor: the early rows the radar exists to find. A protocol is
// pre-token when its index entry records no token (no market cap, no CoinGecko id, no symbol); the
// snapshot's live-token protocols are kept apart and shown as the market's own values, never mixed into
// the ranked board.
//
// Implied value follows only from the snapshot's own figures (model "radar-4"). The base multiple is
// no longer one flat number: it is the category's own market evidence, stabilised by shrinkage. For
// every category, the median mcap/TVL of the snapshot's token-issued protocols is that category's raw
// multiple; the value the model uses pulls it toward the global median in proportion to how little
// evidence backs it, so a three-protocol category whispers where a thirty-protocol category speaks:
//
//   categoryMultiple = (n x categoryMedian + K x globalMedian) / (n + K), K = multiple_shrinkage_k,
//                      clamped to [multiple_floor, multiple_cap] = [0.05, 3.0]
//   growth     = clamp(change_7d, -60, 120) per cent
//   growthMult = 1 + (growth / 100) x GROWTH_WEIGHT
//   maturity   = 0.6 + min(age_days, 1095) / 1095 x 0.4   (age_days unknown: 365)
//   implied    = max(1, round(tvl_usd x categoryMultiple x growthMult x maturity))
//
// The early rows below the watchlist floor are chosen by a composite score from the same snapshot
// figures (log TVL for size, the clamped 7-day growth for momentum, and novelty, which favours the
// young), with a per-chain cap so one chain cannot fill the radar; the value model above then ranks
// every chosen row on the one scale.
//
// The radar-4 additions give every row its evidence in words. Each row carries a thesis built only
// from the snapshot's figures (its TVL rank inside its category, its banded 7-day move, its age, its
// chain count, and its implied multiple set against the category's raw median), risk flags for the
// four dangers the snapshot itself can show (a sharp weekly fall, youth, a thin category, a single
// chain), and a confidence score that counts how much evidence backs the row's multiple. The farm
// plan sizes its position by that confidence and warns about the row's worst flag in its log step.
//
// The constants are the house model's, stated in the dashboard and changeable in the model sandbox. No
// protocol name is ever special-cased: the same function scores every row, and the multiples are
// recomputed from the snapshot on every run, so the ranking is fully deterministic.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them and the sandbox may change them. */
export interface ModelConstants {
  /** The global median mcap/TVL across the snapshot's issued protocols: the fallback multiple. */
  base_multiple: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  /** The floor a category multiple is clamped to. */
  multiple_floor: number;
  /** The cap a category multiple is clamped to. */
  multiple_cap: number;
  /** Issued protocols a category needed before its own median was used under radar-2; kept for the dashboard's model panel. */
  min_category_samples: number;
  /** The shrinkage weight: a category median counts as this many extra global-median samples. */
  multiple_shrinkage_k: number;
}

export const MODEL: ModelConstants = {
  // The sealed snapshot's own global median (recomputed from the snapshot at run time; this static
  // value is the same number, kept so the dashboard's model panel can state the fallback).
  base_multiple: 0.1689,
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  multiple_floor: 0.05,
  multiple_cap: 3.0,
  min_category_samples: 3,
  multiple_shrinkage_k: 4,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-4';

/** How many pre-token protocols below the watchlist floor the early radar carries, by composite score. */
export const EARLY_ROWS = 160;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/**
 * One danger the snapshot itself can show on a row, in the order the farm plan warns about them:
 * a sharp weekly fall, youth, a category whose multiple rests on few issued protocols, one chain.
 */
export type RiskFlag = 'sharp_drop' | 'new_protocol' | 'thin_category' | 'single_chain';

/** How many board rows carry each risk flag: the dashboard's risk summary strip. */
export interface RiskSummary {
  sharp_drop: number;
  new_protocol: number;
  thin_category: number;
  single_chain: number;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  /** Why this row is on the radar, in one or two sentences of the snapshot's own figures. */
  thesis: string;
  /** The snapshot-visible dangers on this row, worst first; empty when none apply. */
  risk_flags: RiskFlag[];
  /** How much evidence backs this row's multiple, 0..1. */
  confidence: number;
  model: {
    base_multiple: number;
    category_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  thesis: string;
  risk_flags: RiskFlag[];
  confidence: number;
  category_multiple: number;
  growth_multiplier: number;
  maturity_multiplier: number;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** One category's evidence: its median mcap/TVL and how many issued protocols it rests on. */
export interface CategoryMultiple {
  category: string;
  multiple: number;
  samples: number;
}

/** The category multiples a snapshot supports: the per-category table and the global fallback. */
export interface CategoryTable {
  table: CategoryMultiple[];
  global: number;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
  category_multiples: CategoryMultiple[];
  global_multiple: number;
  risk_summary: RiskSummary;
  model_formula: string;
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** The middle value of a sorted copy, or the mean of the two middle values; NaN when empty. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  if (n === 0) return NaN;
  const mid = n >> 1;
  return n % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** A raw multiple clamped to the model's band and rounded to four decimals. */
function clampMultiple(value: number, model: ModelConstants): number {
  const floor = finite(model.multiple_floor, 0.05);
  const cap = finite(model.multiple_cap, 3.0);
  if (!Number.isFinite(value)) return round4(finite(model.base_multiple, 0.1689));
  return round4(Math.min(cap, Math.max(floor, value)));
}

/**
 * The category multiples a snapshot supports, derived from its own issued protocols: for each
 * category, the median mcap/TVL of its issued protocols (mcap_usd != null and tvl_usd > 0), shrunk
 * toward the global median by the shrinkage weight, so a category resting on two protocols lands
 * near the global figure and one resting on forty barely moves. The table is sorted by multiple,
 * strongest first, ties broken by category name, so it is deterministic. No protocol name is
 * consulted anywhere.
 */
export function categoryMultiples(snapshot: Snapshot, model: ModelConstants = MODEL): CategoryTable {
  const byCategory = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snapshot.protocols) {
    if (p.mcap_usd === null || !(p.tvl_usd > 0)) continue;
    const ratio = p.mcap_usd / p.tvl_usd;
    if (!Number.isFinite(ratio)) continue;
    all.push(ratio);
    if (p.category !== null) {
      const list = byCategory.get(p.category) ?? [];
      list.push(ratio);
      byCategory.set(p.category, list);
    }
  }
  const k = Math.max(0, finite(model.multiple_shrinkage_k, 4));
  const global = all.length > 0 ? clampMultiple(median(all), model) : round4(finite(model.base_multiple, 0.1689));
  const table: CategoryMultiple[] = [...byCategory.entries()].map(([category, ratios]) => {
    const n = ratios.length;
    const shrunk = (n * median(ratios) + k * global) / (n + k);
    return { category, multiple: clampMultiple(shrunk, model), samples: n };
  });
  table.sort((a, b) => b.multiple - a.multiple || (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));
  return { table, global };
}

/** Digits with thousands separators, written out so the output never depends on ICU data. */
function grouped(n: number): string {
  return String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** A TVL or value in the dashboard's short form: $1.23B, $45.6M, $789K, else the grouped dollars. */
function usdShort(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${grouped(n)}`;
}

/** A signed percentage with two decimals, as the dashboard shows it. */
function pct(n: number): string {
  return `${n > 0 ? '+' : ''}${n.toFixed(2)}%`;
}

/** A multiple the way the dashboard writes it: at most three decimals, then an x. */
function mult(n: number): string {
  return `${(Math.round(n * 1000) / 1000).toString()}x`;
}

/**
 * The raw category medians behind the shrunk multiples: the median mcap/TVL of each category's
 * issued protocols, and the global median across all of them. The thesis quotes these, so a row's
 * implied multiple is set against the market evidence itself, not the shrunk figure it was scored
 * with. A category with no issued protocol has no entry; its rows quote the global median.
 */
export function categoryMedians(snapshot: Snapshot): { byCategory: Map<string, number>; global: number } {
  const byCategory = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snapshot.protocols) {
    if (p.mcap_usd === null || !(p.tvl_usd > 0)) continue;
    const ratio = p.mcap_usd / p.tvl_usd;
    if (!Number.isFinite(ratio)) continue;
    all.push(ratio);
    if (p.category !== null) {
      const list = byCategory.get(p.category) ?? [];
      list.push(ratio);
      byCategory.set(p.category, list);
    }
  }
  const medians = new Map<string, number>();
  for (const [category, ratios] of byCategory) medians.set(category, round4(median(ratios)));
  return { byCategory: medians, global: all.length > 0 ? round4(median(all)) : round4(MODEL.base_multiple) };
}

/** How many issued protocols a snapshot carries in all: the sample count a category-less row rests on. */
function issuedCount(snapshot: Snapshot): number {
  let n = 0;
  for (const p of snapshot.protocols) if (p.mcap_usd !== null && p.tvl_usd > 0) n++;
  return n;
}

/**
 * Where each protocol stands inside its own category by TVL: its rank and the category's size.
 * Every snapshot protocol in the category counts, issued or not; ties break by slug, so the ranks
 * are deterministic. A protocol with no category recorded gets no entry.
 */
export function categoryTvlRanks(snapshot: Snapshot): Map<string, { rank: number; size: number }> {
  const byCategory = new Map<string, SnapshotProtocol[]>();
  for (const p of snapshot.protocols) {
    if (p.category === null) continue;
    const list = byCategory.get(p.category) ?? [];
    list.push(p);
    byCategory.set(p.category, list);
  }
  const ranks = new Map<string, { rank: number; size: number }>();
  for (const list of byCategory.values()) {
    const sorted = [...list].sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
    sorted.forEach((p, i) => ranks.set(p.slug, { rank: i + 1, size: sorted.length }));
  }
  return ranks;
}

/**
 * The risk flags one row carries, worst first: a 7-day fall of 20% or more, an age under 90 days,
 * a category whose multiple rests on fewer than five issued protocols, a single chain. Every test
 * reads the snapshot's own figures; an unrecorded age is never guessed into the new-protocol flag,
 * and a protocol with no chain recorded is not called single-chain.
 */
export function riskFlagsFor(p: SnapshotProtocol, age: number | null, categorySamples: number): RiskFlag[] {
  const flags: RiskFlag[] = [];
  if (p.change_7d !== null && p.change_7d <= -20) flags.push('sharp_drop');
  if (age !== null && age < 90) flags.push('new_protocol');
  if (categorySamples < 5) flags.push('thin_category');
  if (p.chains.length === 1) flags.push('single_chain');
  return flags;
}

/**
 * How much evidence backs one row's multiple, 0..1: the category's issued sample count shrunk the
 * same way the multiple itself is (n / (n + K)), plus 0.05 when the snapshot records a 7-day change
 * for the protocol and 0.05 when it records a listing age, capped at 1. A row whose category has
 * no issued protocol rests on the global count instead, the same fallback its multiple uses.
 */
export function confidenceFor(categorySamples: number, hasChange: boolean, age: number | null, model: ModelConstants = MODEL): number {
  const k = Math.max(0, finite(model.multiple_shrinkage_k, 4));
  const base = categorySamples / (categorySamples + k);
  return round4(Math.min(1, base + (hasChange ? 0.05 : 0) + (age !== null ? 0.05 : 0)));
}

/** The 7-day move in banded words, from the snapshot's own figure. */
function moveBand(v: number): string {
  if (v <= -20) return 'fell sharply';
  if (v <= -10) return 'fell steeply';
  if (v <= -2) return 'eased';
  if (v < 2) return 'was roughly flat';
  if (v < 10) return 'edged up';
  if (v < 30) return 'climbed';
  return 'surged';
}

/** How an implied multiple stands against a median, in banded words for the ratio between them. */
function multipleBand(ratio: number): string {
  if (ratio >= 1.25) return 'well above';
  if (ratio >= 1.05) return 'above';
  if (ratio >= 0.95) return 'in line with';
  if (ratio >= 0.8) return 'below';
  return 'well below';
}

/**
 * Why one protocol is on the radar, in two sentences of the snapshot's own figures: its TVL rank
 * inside its category and its chain count, then its banded 7-day move, its age, and its implied
 * multiple set against the raw median of its category (or the global median when the snapshot
 * records no category, or the category has no issued protocol to take a median of). Nothing here
 * is looked up anywhere else, and no figure is rounded into a claim it does not support.
 */
export function thesisFor(
  p: SnapshotProtocol,
  opts: { age: number | null; implied: number; median: number; medianScope: string; rankInfo: { rank: number; size: number } | null },
): string {
  const chains =
    p.chains.length === 0
      ? 'no chain is recorded for it'
      : p.chains.length === 1
        ? `it runs on a single chain (${p.chains[0]!})`
        : `it runs on ${p.chains.length} chains`;
  const head =
    opts.rankInfo !== null && p.category !== null
      ? `${p.name} holds ${usdShort(p.tvl_usd)} of TVL, #${opts.rankInfo.rank} of ${opts.rankInfo.size} in ${p.category} by TVL, and ${chains}.`
      : `${p.name} holds ${usdShort(p.tvl_usd)} of TVL and ${chains}; the snapshot records no category for it.`;
  const parts: string[] = [];
  if (p.change_7d === null) parts.push('no 7-day change is recorded');
  else parts.push(`TVL ${moveBand(p.change_7d)} at ${pct(p.change_7d)} over 7 days`);
  parts.push(opts.age === null ? 'its listing age is unrecorded' : `it has run ${grouped(opts.age)} days with no token`);
  if (p.tvl_usd > 0 && opts.median > 0) {
    const impliedMultiple = opts.implied / p.tvl_usd;
    parts.push(`its implied multiple of ${mult(impliedMultiple)} sits ${multipleBand(impliedMultiple / opts.median)} the ${opts.medianScope} median of ${mult(opts.median)}`);
  }
  return `${head} ${parts.join('; ')}.`;
}

/** The three multipliers and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
  categoryMultiple?: number,
): { implied: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null; categoryMultiple: number } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const multiple = categoryMultiple ?? model.base_multiple;
  const implied = Math.max(1, Math.round(protocol.tvl_usd * multiple * growthMult * maturityMult));
  return { implied, growthPct, growthMult, maturityMult, age, categoryMultiple: multiple };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The headline sentence's figures: how many watchlist slugs, how many rows, how many live protocols. */
export interface BoardSummary {
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but the
  // board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: pre-token protocols below the watchlist floor, chosen by a composite score
  // from the snapshot's own figures — log TVL for size, the model's clamped 7-day growth for
  // momentum, and novelty (1 - age / maturity_days, clamped; an unknown age is neutral at 0.5).
  // A per-chain cap keeps one chain from filling the radar: the first pass takes at most
  // EARLY_CHAIN_CAP rows per primary chain, and rows the cap skipped fill any remainder in score
  // order. Ties break by slug, so the choice is deterministic. Never a replacement for a watchlist
  // row: a chosen protocol stays chosen.
  const earlyScore = (p: SnapshotProtocol): number => {
    const growth = Math.min(model.growth_cap, Math.max(model.growth_floor, finite(p.change_7d, 0)));
    const age = ageDays(snapshot.as_of, p.listed_at);
    const novelty = age === null ? 0.5 : Math.min(1, Math.max(0, 1 - age / model.maturity_days));
    return Math.log10(Math.max(1, p.tvl_usd)) + 1.5 * (growth / model.growth_cap) + novelty;
  };
  const candidates = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .map((p) => ({ p, score: earlyScore(p) }))
    .sort((a, b) => b.score - a.score || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  const EARLY_CHAIN_CAP = 40;
  const chainCounts = new Map<string, number>();
  const early: SnapshotProtocol[] = [];
  const capSkipped: SnapshotProtocol[] = [];
  for (const { p } of candidates) {
    if (early.length >= EARLY_ROWS) break;
    const key = p.chains[0] ?? '(no chain recorded)';
    const count = chainCounts.get(key) ?? 0;
    if (count >= EARLY_CHAIN_CAP) {
      capSkipped.push(p);
      continue;
    }
    chainCounts.set(key, count + 1);
    early.push(p);
  }
  for (const p of capSkipped) {
    if (early.length >= EARLY_ROWS) break;
    early.push(p);
  }
  for (const p of early) chosen.set(p.slug, p);

  // The category multiples come from the snapshot itself, computed once for the whole board.
  const { table, global } = categoryMultiples(snapshot, model);
  const multiples = new Map(table.map((t) => [t.category, t.multiple]));
  // The radar-4 evidence, also computed once: how many issued protocols back each category, the
  // raw medians the theses quote, and every protocol's TVL rank inside its category.
  const samples = new Map(table.map((t) => [t.category, t.samples]));
  const globalSamples = issuedCount(snapshot);
  const medians = categoryMedians(snapshot);
  const tvlRanks = categoryTvlRanks(snapshot);
  const scored = [...chosen.values()].map((p) => {
    const multiple = p.category !== null ? multiples.get(p.category) ?? global : global;
    const { implied, growthPct, growthMult, maturityMult, age, categoryMultiple } = impliedValue(p, snapshot.as_of, model, multiple);
    return { p, implied, growthPct, growthMult, maturityMult, age, categoryMultiple };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => {
    const n = s.p.category !== null ? (samples.get(s.p.category) ?? 0) : globalSamples;
    const flags = riskFlagsFor(s.p, s.age, n);
    const confidence = confidenceFor(n, s.p.change_7d !== null, s.age, model);
    const categoryMedian = s.p.category !== null ? medians.byCategory.get(s.p.category) : undefined;
    const thesis = thesisFor(s.p, {
      age: s.age,
      implied: s.implied,
      median: categoryMedian ?? medians.global,
      medianScope: categoryMedian !== undefined ? `${s.p.category}` : 'global',
      rankInfo: tvlRanks.get(s.p.slug) ?? null,
    });
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token' as const,
      age_days: s.age,
      implied_value_usd: s.implied,
      thesis,
      risk_flags: flags,
      confidence,
      model: {
        base_multiple: s.categoryMultiple,
        category_multiple: s.categoryMultiple,
        growth_pct: s.growthPct,
        growth_multiplier: round4(s.growthMult),
        maturity_multiplier: round4(s.maturityMult),
        age_days: s.age,
      },
      farm_steps: farmSteps(s.p, s.age, confidence, flags).map(stepText),
    };
  });
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/**
 * How much capital one farm position needs: the protocol's TVL band sets the full size, and the
 * row's confidence scales it — the full size at 0.7 or more, three quarters from 0.4 up, half
 * below that — so a thinly evidenced row is farmed small until its multiple earns more trust.
 */
function capitalFor(p: SnapshotProtocol, confidence: number): number {
  const base = p.tvl_usd >= 5_000_000_000 ? 250 : p.tvl_usd >= 1_000_000_000 ? 150 : p.tvl_usd >= 100_000_000 ? 100 : 50;
  const factor = confidence >= 0.7 ? 1 : confidence >= 0.4 ? 0.75 : 0.5;
  return Math.max(10, Math.round((base * factor) / 5) * 5);
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return `Supply $${capital} of USDC to ${name} on ${chain}, then borrow $10 of a stablecoin against it and repay the borrow within the week so the position records both a supply and a borrow.`;
  }
  if (c.includes('index')) {
    return `Buy $${capital} of the ${name} index token on ${chain} and hold the token so the position tracks the whole basket the index follows.`;
  }
  if (c.includes('dex') || c.includes('yield') || c.includes('farm') || c.includes('aggregator')) {
    return `Deposit $${capital} into ${name}'s highest-TVL pool or vault on ${chain}, choosing the pool whose 7-day APY the protocol's own page lists, and keep the LP or vault receipt.`;
  }
  if (c.includes('bridge')) {
    return `Bridge $${capital} of USDC into ${chain} through ${name}, then swap half of the bridged USDC for the chain's gas token so the transfer ends in a real position on the destination chain.`;
  }
  if (c.includes('staking') || c.includes('restak')) {
    return `Stake $${capital} of the chain's staking asset through ${name} on ${chain} and keep the liquid staking receipt instead of selling it.`;
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('option') || c.includes('basis')) {
    return `Deposit $${capital} of USDC as margin on ${name} on ${chain}, open one small 2x position, and set a stop-loss so the trade can close without a liquidation.`;
  }
  if (c.includes('prediction')) {
    return `Fund $${capital} on ${name} and place one position on a market that resolves within 30 days, then leave the position alone until it resolves.`;
  }
  if (c.includes('curator') || c.includes('allocator')) {
    return `Deposit $${capital} into a ${name} vault on ${chain} and keep the vault shares until the curator's next rebalance.`;
  }
  if (c.includes('stable')) {
    return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it in the protocol's own savings or staking module.`;
  }
  if (c.includes('rwa')) {
    return `Mint $${capital} of the protocol's yield-bearing asset on ${chain} and hold it so the position earns the underlying real-world yield.`;
  }
  if (c.includes('insurance')) {
    return `Buy $${capital} of cover from ${name} on ${chain} for a protocol you already use, and keep the policy until it expires.`;
  }
  if (c.includes('launchpad') || c.includes('locker')) {
    return `Lock $${capital} in ${name} on ${chain} to qualify for launch allocations, and keep the lock for the full qualifying period the protocol publishes.`;
  }
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The weekly qualifying action, again from the category, so the wallet stays active. */
function weeklyFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return `Repay $5 of the borrow and borrow it again, or add $5 of supply, so the position moves every week.`;
  }
  if (c.includes('dex') || c.includes('yield') || c.includes('farm') || c.includes('aggregator') || c.includes('index')) {
    return `Add or remove $5 of liquidity, or claim and re-deposit the vault yield, so the position moves every week.`;
  }
  if (c.includes('bridge')) {
    return `Bridge $5 to a second chain, or back again, so the wallet keeps a bridging history.`;
  }
  if (c.includes('staking') || c.includes('restak')) {
    return `Claim the staking rewards and restake them, so the position compounds every week.`;
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('option') || c.includes('basis')) {
    return `Close the small position and open a fresh one, or move the stop-loss, so the account stays active.`;
  }
  if (c.includes('prediction')) {
    return `Place one more small position on a market resolving soon, or claim a resolved payout.`;
  }
  return `Make one small qualifying action, such as a deposit, a swap or a vote, so the wallet stays active.`;
}

/** The log step's warning for a row's worst flag, in the priority the flags are stored in. */
const FLAG_NOTES: Record<RiskFlag, string> = {
  sharp_drop: ` Risk flag: its TVL fell at least 20% in the last 7 days, so re-check the protocol's own announcements before adding anything.`,
  new_protocol: ` Risk flag: it is under 90 days old, so treat its figures as provisional and re-check them before sizing up.`,
  thin_category: ` Risk flag: its category's multiple rests on fewer than five issued protocols, so treat the implied value as a rough guide.`,
  single_chain: ` Risk flag: it runs on a single chain, so a problem on that chain reaches the whole position.`,
};

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived from
 * the protocol's own record (category, chains, TVL, age, 7-day change) and the radar-4 evidence on
 * its row, never from a hand-written list of names: the setup names the chain count, a TVL-banded
 * gas budget and a position size scaled by the row's confidence, the hold step checks on a
 * TVL-banded rhythm and warns after a sharp weekly fall, the claim step walks every chain the
 * wallet farmed on, and the log step records what the category's risk actually is and warns about
 * the row's worst risk flag.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, confidence: number, flags: RiskFlag[]): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p, confidence);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const chainCount = p.chains.length;
  const gasBudget = p.tvl_usd >= 1_000_000_000 ? 8 : p.tvl_usd >= 100_000_000 ? 5 : 3;
  const band = confidence >= 0.7 ? 'high' : confidence >= 0.4 ? 'moderate' : 'low';
  const sizing = ` Plan the position at about $${capital}: confidence in this row is ${band} (${confidence.toFixed(2)}), so ${
    band === 'high'
      ? 'the full size is reasonable'
      : band === 'moderate'
        ? 'start at this reduced size and add only after a clean check'
        : 'keep the size small until more evidence backs the multiple'
  }.`;
  const setup =
    (chainCount > 1
      ? `Use a fresh wallet that holds only the funds you plan to farm. ${p.name} runs on ${chainCount} chains: start on ${chain}, fund the wallet with about $${gasBudget} of gas for the first month of transactions, and keep its seed phrase offline.`
      : `Use a fresh wallet that holds only the funds you plan to farm, fund it with about $${gasBudget} of ${chain}'s gas token for a month of transactions, and keep its seed phrase offline.`) + sizing;
  const checkRhythm = p.tvl_usd >= 1_000_000_000 ? 'once a week' : p.tvl_usd >= 100_000_000 ? 'once every two weeks' : 'once a month';
  let holdText = `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot, and check the position ${checkRhythm} instead of moving it.`;
  if (p.change_7d !== null && p.change_7d <= -20) {
    holdText += ` Its TVL fell sharply over the last 7 days, so re-check the position before adding anything more, and again after any further steep weekly drop.`;
  }
  const claim =
    chainCount > 1
      ? `Before you withdraw, open the protocol's own points or rewards page for each of the ${chainCount} chains you farmed on, starting from its official site or docs, check whether this wallet earned points on that chain, and claim only through the link it publishes; never pay a fee to claim, and never sign a transaction a stranger sent you.`
      : `Before you withdraw, open the protocol's own points or rewards page from its official site or docs, check whether this wallet earned points, and claim only through the link it publishes; never pay a fee to claim, and never sign a transaction a stranger sent you.`;
  const cat = (p.category ?? '').toLowerCase();
  let logText = `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`;
  if (cat.includes('lend') || cat.includes('cdp') || cat.includes('collateral')) {
    logText += ` For this lending position, record the health factor at every check as well.`;
  } else if (cat.includes('dex') || cat.includes('yield') || cat.includes('farm') || cat.includes('aggregator') || cat.includes('index')) {
    logText += ` For this liquidity position, record your pool share and the impermanent loss at every check as well.`;
  }
  if (flags.length > 0) logText += FLAG_NOTES[flags[0]!];
  return [
    {
      text: setup,
      cost: `about $${gasBudget} of gas for the first transactions`,
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: weeklyFor(p),
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: holdText,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: claim,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: logText,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    thesis: row.thesis,
    risk_flags: row.risk_flags,
    confidence: row.confidence,
    category_multiple: row.model.category_multiple,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
  };
}

/** The model's formula as one line of English, with the constants it actually runs. */
function modelFormula(model: ModelConstants): string {
  const k = finite(model.multiple_shrinkage_k, 4);
  return `implied_value_usd = round(tvl_usd * category_multiple * (1 + clamp(change_7d, ${model.growth_floor}, ${model.growth_cap}) / 100 * ${model.growth_weight}) * (${model.maturity_floor} + min(age_days, ${model.maturity_days}) / ${model.maturity_days} * ${model.maturity_range})), where category_multiple is the median mcap/TVL of token-issued protocols in the same category shrunk toward the global median by its sample count ((n * category median + ${k} * global median) / (n + ${k})), clamped to [${finite(model.multiple_floor, 0.05)}, ${finite(model.multiple_cap, 3)}]. Each row's confidence is n / (n + ${k}) for its category's issued sample count n, plus 0.05 when a 7-day change is recorded and 0.05 when a listing age is recorded, capped at 1. Each row also carries a thesis (its TVL rank in its category, its banded 7-day move, its age, its chain count, and its implied multiple against the category's raw median) and risk flags derived only from the snapshot's own figures: sharp_drop (7-day change at or below -20%), new_protocol (under 90 days old), thin_category (fewer than five issued protocols in the category), single_chain.`;
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const { table, global } = categoryMultiples(snapshot, model);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const risk_summary: RiskSummary = { sharp_drop: 0, new_protocol: 0, thin_category: 0, single_chain: 0 };
  for (const r of board) for (const f of r.risk_flags) risk_summary[f]++;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    // The dashboard reads base_multiple as the model's single base number; here it carries the
    // snapshot's own computed global median, the fallback every thin category uses.
    model: { ...model, base_multiple: global },
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map(radarRow),
    live,
    category_multiples: table,
    global_multiple: global,
    risk_summary,
    model_formula: modelFormula(model),
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
