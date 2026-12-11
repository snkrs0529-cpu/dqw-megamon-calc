import { ATTACK_TYPE_LABELS, ELEMENT_KEYS, ELEMENT_LABELS, type Battle } from '../lib/data/megamonSchema'
import type { AttackType, BonusState, SkillElement } from '../lib/damage'
import type { AppState } from '../state'
import { NumberField, Section, Segmented } from './ui'

export function SkillInput({
  state,
  battle,
  update,
}: {
  state: AppState
  battle: Battle
  update: (p: Partial<AppState>) => void
}) {
  const physical = state.attackType === 'slash' || state.attackType === 'martial'
  const setBonus = (p: Partial<BonusState>) => update({ bonuses: { ...state.bonuses, ...p } })

  const elementOptions: { value: SkillElement; label: string; sub?: string }[] = [
    { value: 'none', label: '無属性' },
    ...ELEMENT_KEYS.map((k) => ({
      value: k as SkillElement,
      // 5列だと「ジバリア」が折り返すので、ボタンでは略称にする
      label: k === 'jibaria' ? 'ジバ' : ELEMENT_LABELS[k],
      sub: battle.elementResist[k],
    })),
  ]

  return (
    <Section step={3} title="スキル">
      <Segmented<AttackType>
        label="種類"
        value={state.attackType}
        onChange={(v) => update({ attackType: v })}
        options={(['slash', 'martial', 'spell', 'breath'] as const).map((k) => ({
          value: k,
          label: ATTACK_TYPE_LABELS[k],
          sub: battle.attackTypeResist[k],
        }))}
      />

      <Segmented<SkillElement>
        label="属性（下の記号は選択中の敵の耐性）"
        value={state.element}
        onChange={(v) => update({ element: v })}
        columns={5}
        options={elementOptions}
      />

      {physical ? (
        <NumberField
          label="スキルのダメージ倍率"
          value={state.skillMultiplierPct}
          onChange={(v) => update({ skillMultiplierPct: v })}
          suffix="%"
          help="スキル説明の「威力◯◯%」。通常攻撃は100"
        />
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <NumberField
            label="基礎威力"
            value={state.basePower}
            onChange={(v) => update({ basePower: v })}
            help="攻略サイトの「基礎威力」表の値"
          />
          <NumberField
            label="ステ上限（任意）"
            value={state.statCap}
            onChange={(v) => update({ statCap: v })}
            help="分かる場合だけ。0なら確認しない"
          />
        </div>
      )}

      <div className="rounded-xl bg-slate-50 p-3">
        <div className="mb-1 text-sm font-bold text-slate-700">与ダメージ増加（装備・こころ・心珠の合計）</div>
        <p className="mb-2 text-xs text-slate-500">テンション・ゾーンがかかる前の値を入れてください（5の欄で自動で増えます）。</p>
        <div className="grid grid-cols-2 gap-3">
          <NumberField
            label="属性ダメージ"
            value={state.bonuses.elementPct}
            onChange={(v) => setBonus({ elementPct: v })}
            suffix="%"
          />
          {physical && (
            <NumberField
              label="斬撃・体技ダメージ"
              value={state.bonuses.slashMartialPct}
              onChange={(v) => setBonus({ slashMartialPct: v })}
              suffix="%"
            />
          )}
          {state.attackType === 'spell' && (
            <NumberField
              label="呪文ダメージ"
              value={state.bonuses.spellPct}
              onChange={(v) => setBonus({ spellPct: v })}
              suffix="%"
            />
          )}
          {state.attackType === 'breath' && (
            <NumberField
              label="ブレスダメージ"
              value={state.bonuses.breathPct}
              onChange={(v) => setBonus({ breathPct: v })}
              suffix="%"
            />
          )}
          <NumberField
            label={`系統特攻（${battle.family}）`}
            value={state.bonuses.familyPct}
            onChange={(v) => setBonus({ familyPct: v })}
            suffix="%"
          />
        </div>
      </div>
    </Section>
  )
}
