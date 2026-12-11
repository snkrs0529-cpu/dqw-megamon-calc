import type { DamageResult } from '../lib/damage'
import { fmtHits, fmtPct } from '../format'
import { Section } from './ui'


export function ResultPanel({
  result,
  battleName,
  usesSymbolOnly,
  defenseEstimated,
}: {
  result: DamageResult
  battleName: string
  usesSymbolOnly: boolean
  defenseEstimated: boolean
}) {
  const sameHits = result.hitsToKillBest === result.hitsToKillWorst
  return (
    <Section step={6} title="結果">
      <div className="text-xs text-slate-500">対象：{battleName}</div>

      <div className="rounded-xl bg-indigo-50 p-4 text-center">
        <div className="text-xs text-indigo-700">最大HPに対する割合</div>
        <div className="text-3xl font-extrabold tabular-nums text-indigo-900">
          {fmtPct(result.hpPercentMin)}〜{fmtPct(result.hpPercentMax)}
          <span className="text-lg">%</span>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-2 text-center">
        <div className="rounded-xl bg-slate-50 p-3">
          <dt className="text-xs text-slate-500">1回あたりのダメージ</dt>
          <dd className="text-lg font-bold tabular-nums">
            {result.min.toLocaleString()}〜{result.max.toLocaleString()}
          </dd>
        </div>
        <div className="rounded-xl bg-slate-50 p-3">
          <dt className="text-xs text-slate-500">撃破に必要な回数</dt>
          <dd className="text-lg font-bold tabular-nums">
            {sameHits ? fmtHits(result.hitsToKillBest) : `${fmtHits(result.hitsToKillBest)}〜${fmtHits(result.hitsToKillWorst)}`}
          </dd>
        </div>
      </dl>

      {(result.warnings.length > 0 || usesSymbolOnly || defenseEstimated) && (
        <ul className="space-y-1 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
          {result.warnings.map((w) => (
            <li key={w}>⚠ {w}</li>
          ))}
          {usesSymbolOnly && <li>⚠ この敵は耐性の実測倍率が無いため、記号からの代表値で計算しています。</li>}
          {defenseEstimated && <li>⚠ この敵の守備力は不明のため、仮の値で計算しています。</li>}
        </ul>
      )}

      <details className="text-sm">
        <summary className="cursor-pointer py-2 text-slate-600">与ダメージ増加の内訳を見る</summary>
        <table className="w-full text-xs">
          <thead>
            <tr className="text-slate-500">
              <th className="py-1 text-left font-normal">項目</th>
              <th className="py-1 text-right font-normal">装備等</th>
              <th className="py-1 text-right font-normal">テンション等</th>
              <th className="py-1 text-right font-normal">合計</th>
            </tr>
          </thead>
          <tbody>
            {result.pctGroups.map((g) => (
              <tr key={g.label} className="border-b border-slate-100 align-top">
                <td className="py-1 text-slate-600">
                  {g.label}
                  {g.extras.map((e) => (
                    <div key={e.label} className="text-[11px] text-slate-500">
                      ＋{e.label} {e.pct}%
                    </div>
                  ))}
                </td>
                <td className="py-1 text-right tabular-nums">{g.base}%</td>
                <td className="py-1 text-right tabular-nums">{g.scaled}%</td>
                <td className="py-1 text-right font-bold tabular-nums">{g.total}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>

      <details className="text-sm">
        <summary className="cursor-pointer py-2 text-slate-600">計算の内訳を見る</summary>
        <table className="w-full text-xs">
          <tbody>
            {result.breakdown.map((b) => (
              <tr key={b.label} className="border-b border-slate-100">
                <td className="py-1 text-slate-600">{b.label}</td>
                <td className="py-1 text-right tabular-nums">{Number.isInteger(b.value) ? b.value : `×${b.value.toFixed(3)}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>

      <p className="rounded-xl border border-slate-200 p-3 text-xs text-slate-600">
        ※ 表示している数値は攻略サイトの検証をもとにした<strong>推定値</strong>です。超会心・超暴走、一部の職業特性、
        敵のバフなどは含まれておらず、実際のダメージとは異なる場合があります。
      </p>
    </Section>
  )
}
