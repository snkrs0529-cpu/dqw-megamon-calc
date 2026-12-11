import { damageConstants as C, type JobId } from '../lib/damage'
import type { AppState } from '../state'
import { NumberField, Section, SelectField } from './ui'

const ZONE_TEXT = {
  skill: 'ゾーン中はスキルダメージ+150%',
  element: 'ゾーン中は全属性ダメージ+150%',
  crit: 'ゾーン中は会心・暴走ダメージ+230%',
  rate: 'ゾーン中は会心・暴走率アップ（ダメージ計算には影響なし）',
} as const

export function PowerInput({ state, update }: { state: AppState; update: (p: Partial<AppState>) => void }) {
  const physical = state.attackType === 'slash' || state.attackType === 'martial'
  const job = C.jobOption(state.effects.job)
  return (
    <Section step={2} title="自分（職業・火力）">
      <div>
        <SelectField
          label="職業"
          value={state.effects.job}
          onChange={(v) => update({ effects: { ...state.effects, job: v as JobId } })}
          options={C.JOBS.map((j) => ({ value: j.id, label: j.tier ? `${j.label}（${j.tier}）` : j.label }))}
        />
        <p className="mt-1 text-xs text-slate-500">
          {job.zone ? `${ZONE_TEXT[job.zone]}。職業固有特性は5で選べます。` : '職業を選ぶと、ゾーンの職業ボーナスと職業固有特性を計算に入れられます。'}
        </p>
      </div>
      {physical ? (
        <NumberField
          label="攻撃力"
          value={state.attackPower}
          onChange={(v) => update({ attackPower: v })}
          help="ステータス画面の「攻撃力」を入力（バフ前の値）"
        />
      ) : (
        <NumberField
          label={state.attackType === 'spell' ? '攻撃魔力' : '攻撃力＋きようさ'}
          value={state.magicStat}
          onChange={(v) => update({ magicStat: v })}
          help={
            state.attackType === 'spell'
              ? '呪文は「基礎威力」で計算します。ここはスキルの上限に届いているかの確認だけに使います。'
              : 'ブレスは「基礎威力」で計算します。ここはスキルの上限に届いているかの確認だけに使います。'
          }
        />
      )}
    </Section>
  )
}
