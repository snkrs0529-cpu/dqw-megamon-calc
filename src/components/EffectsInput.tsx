// 5. テンション・ゾーン・職業特性・会心
import { damageConstants as C, effectScale, type BattleEffects, type JobId, type TensionId } from '../lib/damage'
import type { AppState } from '../state'
import { NumberField, Section, Segmented, SelectField } from './ui'

const stageOptions = (max: number, label: (s: number) => string) =>
  Array.from({ length: max + 1 }, (_, s) => ({ value: s, label: s === 0 ? 'なし' : String(s), sub: s === 0 ? undefined : label(s) }))

const JOBS: { value: JobId; label: string }[] = [
  { value: 'none', label: '選ばない' },
  { value: 'makenshi', label: '魔剣士' },
  { value: 'daimadoushi', label: '大魔道士' },
  { value: 'godhand', label: 'ゴッドハンド' },
]

export function EffectsInput({ state, update }: { state: AppState; update: (p: Partial<AppState>) => void }) {
  const e = state.effects
  const set = (p: Partial<BattleEffects>) => update({ effects: { ...e, ...p } })
  const physical = state.attackType === 'slash' || state.attackType === 'martial'
  const scale = effectScale(e)
  const critWord = state.attackType === 'spell' ? '暴走' : '会心'

  return (
    <Section step={5} title="テンション・ゾーン・職業特性・会心">
      <Segmented<TensionId>
        label="テンション"
        value={e.tension}
        onChange={(v) => set({ tension: v })}
        columns={5}
        options={C.TENSION_OPTIONS.map((t) => ({ value: t.id, label: t.label, sub: t.id === 'none' ? undefined : `×${t.factor}` }))}
      />

      <div className="grid grid-cols-1 gap-2">
        <Segmented
          label="ゾーン（自分）"
          value={e.zone ? 'on' : 'off'}
          onChange={(v) => set({ zone: v === 'on' })}
          options={[
            { value: 'off', label: 'なし' },
            { value: 'on', label: 'ゾーン中', sub: '×1.5' },
          ]}
        />
        <div>
          <div className="mb-1 text-sm font-medium text-slate-700">ゾーン中の味方</div>
          <div className="grid grid-cols-2 gap-1.5">
            <Toggle on={e.allyZoneMakenshi} onChange={(v) => set({ allyZoneMakenshi: v })} label="魔剣士系" sub="属性+45%" />
            <Toggle on={e.allyZoneDaimadoushi} onChange={(v) => set({ allyZoneDaimadoushi: v })} label="大魔道士系" sub="会心・暴走+69%" />
          </div>
        </div>
      </div>

      <p className="rounded-xl bg-indigo-50 p-2 text-xs text-indigo-900">
        {scale.factor === 1
          ? '装備・こころの「+○%」の効果はそのまま使われます。'
          : `装備・こころの「+○%」の効果（斬撃・体技/呪文/ブレス、属性、系統、会心ダメージ）が ×${scale.factor} になります（${scale.label}）。`}
        {e.zone && e.tension !== 'none' && ' テンションとゾーンは重ならず、高い方だけが使われます。'}
      </p>

      <SelectField label="職業特性（自分の職業）" value={e.job} onChange={(v) => set({ job: v as JobId })} options={JOBS} />
      {e.job === 'makenshi' && (
        <>
          <Segmented
            label="因果（別枠で掛け算）"
            value={e.ingaStage}
            onChange={(v) => set({ ingaStage: v })}
            columns={7}
            options={stageOptions(C.INGA_STAGE_MAX, (s) => `×${(1 + C.INGA_PER_STAGE * s).toFixed(1)}`)}
          />
          <Segmented
            label="フォースチャージ（属性ダメージに足す）"
            value={e.forceChargeStage}
            onChange={(v) => set({ forceChargeStage: v })}
            columns={7}
            options={stageOptions(C.FORCE_CHARGE_STAGE_MAX, (s) => `+${C.FORCE_CHARGE_ELEMENT_PCT_PER_STAGE * s}%`)}
          />
          <p className="text-xs text-slate-500">ゾーン中は全属性ダメージ+150%も自動で足します。</p>
        </>
      )}
      {e.job === 'godhand' && (
        <>
          {!physical && <p className="text-xs text-amber-800">ゴッドレイジ・騎士道精神は斬撃・体技のときだけ計算に入ります。</p>}
          <Segmented
            label="ゴッドレイジ（斬撃・体技ダメージ+80%）"
            value={e.godRage ? 'on' : 'off'}
            onChange={(v) => set({ godRage: v === 'on' })}
            options={[
              { value: 'off', label: 'なし' },
              { value: 'on', label: '発動中' },
            ]}
          />
          <Segmented
            label="騎士道精神（斬撃・体技ダメージに足す）"
            value={e.kishidouStage}
            onChange={(v) => set({ kishidouStage: v })}
            options={stageOptions(C.KISHIDOU_SLASH_MARTIAL_PCT.length - 1, (s) => `+${C.KISHIDOU_SLASH_MARTIAL_PCT[s]}%`)}
          />
        </>
      )}
      {e.job === 'daimadoushi' && (
        <p className="text-xs text-slate-500">
          ゾーン中は会心・暴走ダメージ+230%を自動で足します（下の「{critWord}あり」のとき）。呪文威力アップは4の「攻撃魔力アップ」、
          フォースブレイクは4の「属性耐性ダウン」で入れてください。
        </p>
      )}
      <NumberField
        label="そのほかの職業特性など（別枠の与ダメ増加）"
        value={e.otherTraitPct}
        onChange={(v) => set({ otherTraitPct: v })}
        suffix="%"
        help="ここにない特性（剣魔合一・魔響の詠唱など）の効果が分かれば入れてください。10なら×1.1"
      />

      <Segmented
        label="会心の一撃（呪文は魔力の暴走）"
        value={e.crit ? 'on' : 'off'}
        onChange={(v) => set({ crit: v === 'on' })}
        options={[
          { value: 'off', label: 'なし' },
          { value: 'on', label: `${critWord}あり` },
        ]}
      />
      {e.crit && (
        <>
          <Segmented
            label="スキルの対象"
            value={e.critTarget}
            onChange={(v) => set({ critTarget: v })}
            options={[
              { value: 'single', label: '単体1回', sub: `×${C.CRIT_MULTIPLIER_SINGLE}` },
              { value: 'multi', label: '全体・多段', sub: `平均×${C.CRIT_MULTIPLIER_MULTI}` },
            ]}
          />
          <NumberField
            label={`${critWord}ダメージ+（装備・こころの合計）`}
            value={e.critDamagePct}
            onChange={(v) => set({ critDamagePct: v })}
            suffix="%"
            help={`${critWord}の倍率に足し算されます（1.6倍＋5% → 1.65倍）。テンション・ゾーンで増えます`}
          />
          <Segmented
            label="補助効果「会心ダメージアップ」"
            value={e.critUpStage}
            onChange={(v) => set({ critUpStage: v })}
            options={C.CRIT_UP_FACTORS.map((f, s) => ({ value: s, label: s === 0 ? 'なし' : `${s}段階`, sub: s === 0 ? undefined : `×${f}` }))}
          />
        </>
      )}
    </Section>
  )
}

function Toggle({ on, onChange, label, sub }: { on: boolean; onChange: (v: boolean) => void; label: string; sub: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onChange(!on)}
      className={
        'flex min-h-12 flex-col items-center justify-center rounded-xl border px-1 py-1.5 text-sm font-medium ' +
        (on ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white text-slate-700 active:bg-slate-100')
      }
    >
      <span>{on ? '✓ ' : ''}{label}</span>
      <span className={'text-[11px] ' + (on ? 'text-indigo-100' : 'text-slate-500')}>{sub}</span>
    </button>
  )
}
