// 表示用の数値の整形
export const fmtPct = (v: number) => (v >= 10 ? v.toFixed(1) : v.toFixed(2))
export const fmtHits = (v: number) => (Number.isFinite(v) ? `${v.toLocaleString()}回` : '倒せない')
