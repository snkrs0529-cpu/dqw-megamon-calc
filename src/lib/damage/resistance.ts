import { RESIST_SYMBOL_MULTIPLIER, RESIST_SYMBOL_THRESHOLDS } from './damageConstants'
import type { ResistSymbol } from './types'

/** 耐性記号を倍率に変換する（代表値） */
export function symbolToMultiplier(symbol: ResistSymbol): number {
  return RESIST_SYMBOL_MULTIPLIER[symbol]
}

/** 実測倍率から、表示上の耐性記号を求める（データの整合性チェック用） */
export function multiplierToSymbol(multiplier: number): ResistSymbol {
  const t = RESIST_SYMBOL_THRESHOLDS
  if (multiplier <= 0) return '無'
  if (multiplier >= t.greatWeak) return '◎'
  if (multiplier >= t.weak) return '◯'
  if (multiplier >= t.neutral) return '－'
  if (multiplier >= t.resist) return '△'
  return '×'
}

/**
 * 記号と実測倍率から、計算に使う倍率を決める。
 * 実測倍率があればそれを使い、なければ記号の代表値を使う。
 */
export function resolveMultiplier(symbol: ResistSymbol, measured?: number): { value: number; measured: boolean } {
  if (measured !== undefined) return { value: measured, measured: true }
  return { value: symbolToMultiplier(symbol), measured: false }
}
