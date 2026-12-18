import { useMemo } from 'react'
import { BuffDebuffInput } from './components/BuffDebuffInput'
import { EffectsInput } from './components/EffectsInput'
import { Footer } from './components/Footer'
import { MegamonSelector } from './components/MegamonSelector'
import { PowerInput } from './components/PowerInput'
import { ResultPanel } from './components/ResultPanel'
import { fmtPct } from './format'
import { SkillInput } from './components/SkillInput'
import { useLocalStorage } from './hooks/useLocalStorage'
import { battleLabel, toDamageTarget, type Megamon } from './lib/data/megamonSchema'
import { megamonData, megamonLoadError } from './lib/data/megamons'
import { calculateDamage } from './lib/damage'
import { INITIAL_STATE, STORAGE_KEY, type AppState } from './state'

export default function App() {
  if (megamonLoadError || !megamonData || megamonData.megamons.length === 0) {
    return (
      <main className="mx-auto max-w-md p-4">
        <h1 className="mb-2 text-lg font-bold">データを読み込めませんでした</h1>
        <pre className="rounded-xl bg-red-50 p-3 text-xs whitespace-pre-wrap text-red-800">
          {megamonLoadError ?? 'data/megamons.json にメガモンが1体もありません。'}
        </pre>
      </main>
    )
  }
  return <Calculator megamons={megamonData.megamons} />
}

function Calculator({ megamons }: { megamons: Megamon[] }) {
  const [state, setState] = useLocalStorage<AppState>(STORAGE_KEY, INITIAL_STATE)
  const update = (p: Partial<AppState>) => setState((s) => ({ ...s, ...p }))
  /** 入力を初期値に戻す（選んでいるメガモンと相手はそのまま） */
  const reset = () => {
    if (!confirm('入力内容を初期値に戻しますか？（選んでいるメガモンはそのまま）')) return
    setState((s) => ({ ...INITIAL_STATE, megamonId: s.megamonId, battleId: s.battleId }))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // 保存されていたIDがデータから消えていたら先頭を使う
  const megamon = megamons.find((m) => m.id === state.megamonId) ?? megamons[0]
  const battle = megamon.battles.find((b) => b.id === state.battleId) ?? megamon.battles[0]

  const target = useMemo(() => toDamageTarget(battle), [battle])
  const result = useMemo(
    () =>
      calculateDamage(
        {
          attackType: state.attackType,
          element: state.element,
          attackPower: state.attackPower,
          skillMultiplierPct: state.skillMultiplierPct,
          basePower: state.basePower,
          statCap: state.statCap,
          statValue: state.magicStat,
          buffs: state.buffs,
          bonuses: state.bonuses,
          effects: state.effects,
        },
        target,
      ),
    [state, target],
  )

  return (
    <>
      <header className="flex items-center justify-between gap-2 bg-indigo-700 px-4 py-3 text-white">
        <div>
          <h1 className="text-lg font-bold">メガモン ダメージ％計算</h1>
          <p className="text-xs text-indigo-200">非公式ファンツール・推定値</p>
        </div>
        <button
          type="button"
          onClick={reset}
          className="h-10 shrink-0 rounded-xl border border-indigo-300/60 px-3 text-sm font-medium text-white active:bg-indigo-800"
        >
          ↺ リセット
        </button>
      </header>

      <main className="mx-auto max-w-md space-y-3 p-3">
        <MegamonSelector
          megamons={megamons}
          megamon={megamon}
          battle={battle}
          onSelectMegamon={(id) => {
            const m = megamons.find((x) => x.id === id)
            update({ megamonId: id, battleId: m?.battles[0]?.id ?? '' })
          }}
          onSelectBattle={(id) => update({ megamonId: megamon.id, battleId: id })}
        />
        <PowerInput state={state} update={update} />
        <SkillInput state={state} battle={battle} update={update} />
        <BuffDebuffInput state={state} update={update} />
        <EffectsInput state={state} update={update} />
        <ResultPanel
          result={result}
          battleName={`${megamon.name} ${battleLabel(battle)}`}
          usesSymbolOnly={!target.measured}
          defenseEstimated={battle.defenseEstimated}
        />
      </main>

      <Footer onReset={reset} />

      {/* 画面下に常に結果の要約を出す（片手で入力しながら確認できるように） */}
      <div className="fixed inset-x-0 bottom-0 border-t border-indigo-200 bg-white/95 px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur">
        <div className="mx-auto flex max-w-md items-center justify-between gap-2">
          <div className="min-w-0 text-xs text-slate-500">
            <div className="truncate">{battle.name}</div>
            <div className="tabular-nums">
              {result.min.toLocaleString()}〜{result.max.toLocaleString()}
            </div>
          </div>
          <div className="text-right text-2xl font-extrabold tabular-nums text-indigo-800">
            {fmtPct(result.hpPercentMin)}〜{fmtPct(result.hpPercentMax)}%
          </div>
        </div>
      </div>
    </>
  )
}
