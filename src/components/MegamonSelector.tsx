import { ATTACK_TYPE_KEYS, ATTACK_TYPE_LABELS, ELEMENT_KEYS, ELEMENT_LABELS, battleLabel, type Battle, type Megamon } from '../lib/data/megamonSchema'
import { Section, Segmented, SelectField } from './ui'

const symbolColor: Record<string, string> = {
  '◎': 'bg-red-600 text-white',
  '◯': 'bg-orange-400 text-white',
  '－': 'bg-slate-200 text-slate-700',
  '△': 'bg-sky-200 text-sky-900',
  '×': 'bg-sky-700 text-white',
  無: 'bg-slate-800 text-white',
}

export function MegamonSelector({
  megamons,
  megamon,
  battle,
  onSelectMegamon,
  onSelectBattle,
}: {
  megamons: Megamon[]
  megamon: Megamon
  battle: Battle
  onSelectMegamon: (id: string) => void
  onSelectBattle: (id: string) => void
}) {
  return (
    <Section step={1} title="メガモン選択">
      <SelectField
        label="メガモン"
        value={megamon.id}
        onChange={onSelectMegamon}
        options={megamons.map((m) => ({ value: m.id, label: `${m.name}（${m.eventName}）` }))}
      />

      {megamon.battles.length > 1 && (
        <Segmented
          label="戦う相手"
          value={battle.id}
          onChange={onSelectBattle}
          columns={Math.min(megamon.battles.length, 3)}
          options={megamon.battles.map((b) => ({ value: b.id, label: b.name, sub: `${b.battle}戦目` }))}
        />
      )}

      <dl className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-sm">
        <div>
          <dt className="text-xs text-slate-500">最大HP</dt>
          <dd className="font-bold tabular-nums">{battle.maxHp.toLocaleString()}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">守備力</dt>
          <dd className="font-bold tabular-nums">
            {battle.defense.toLocaleString()}
            {battle.defenseEstimated && <span className="ml-1 rounded bg-amber-100 px-1 text-[10px] text-amber-800">推定</span>}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">系統</dt>
          <dd className="font-bold">{battle.family}</dd>
        </div>
      </dl>

      <div>
        <div className="mb-1 text-xs text-slate-500">{battleLabel(battle)} の耐性（数字は倍率）</div>
        <div className="grid grid-cols-4 gap-1 text-center text-xs">
          {ATTACK_TYPE_KEYS.map((k) => (
            <ResistChip
              key={k}
              label={ATTACK_TYPE_LABELS[k]}
              symbol={battle.attackTypeResist[k]}
              value={battle.attackTypeMultipliers?.[k]}
            />
          ))}
        </div>
        <div className="mt-1 grid grid-cols-5 gap-1 text-center text-xs">
          {ELEMENT_KEYS.map((k) => (
            <ResistChip key={k} label={ELEMENT_LABELS[k]} symbol={battle.elementResist[k]} value={battle.elementMultipliers?.[k]} />
          ))}
        </div>
      </div>

      <p className="text-xs text-slate-500">
        データ出典：
        <a href={megamon.sourceUrl} target="_blank" rel="noreferrer" className="text-indigo-600 underline">
          {new URL(megamon.sourceUrl).hostname}
        </a>
        （最終確認日：{megamon.updatedAt}）
      </p>

      {megamon.needsReview && megamon.needsReview.length > 0 && (
        <details className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
          <summary className="font-bold">要確認のデータがあります（{megamon.needsReview.length}件）</summary>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {megamon.needsReview.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </details>
      )}
    </Section>
  )
}

function ResistChip({ label, symbol, value }: { label: string; symbol: string; value?: number }) {
  return (
    <div className="rounded-lg border border-slate-200 py-1">
      <div className="text-slate-600">{label}</div>
      <div className="flex items-center justify-center gap-1">
        <span className={'inline-block min-w-5 rounded px-1 font-bold ' + symbolColor[symbol]}>{symbol}</span>
        {value !== undefined && <span className="tabular-nums text-slate-600">{value}</span>}
      </div>
    </div>
  )
}
