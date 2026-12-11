// 5. テンション・ゾーン・職業固有特性・会心・直撃
import { damageConstants as C, effectScale, type BattleEffects, type CritKind, type TensionId } from '../lib/damage'
import type { AppState } from '../state'
import { NumberField, Section, Segmented } from './ui'

const stageOptions = (max: number, label: (s: number) => string) =>
  Array.from({ length: max + 1 }, (_, s) => ({ value: s, label: s === 0 ? 'なし' : String(s), sub: s === 0 ? undefined : label(s) }))

const onOff = (on: boolean, onLabel = '発動中') => ({
  value: on ? 'on' : 'off',
  options: [
    { value: 'off', label: 'なし' },
    { value: 'on', label: onLabel },
  ],
})

/** こころ道で上乗せする量（左右の道の組み合わせでとれる値） */
const kokoroOptions = (values: number[]) => values.map((v) => ({ value: v, label: v === 0 ? 'なし' : `+${v}%` }))

export function EffectsInput({ state, update }: { state: AppState; update: (p: Partial<AppState>) => void }) {
  const e = state.effects
  const set = (p: Partial<BattleEffects>) => update({ effects: { ...e, ...p } })
  const physical = state.attackType === 'slash' || state.attackType === 'martial'
  const scale = effectScale(e)
  const word = state.attackType === 'spell' ? '暴走' : '会心'
  const job = C.jobOption(e.job)

  return (
    <Section step={5} title="テンション・ゾーン・特性・会心">
      <Segmented<TensionId>
        label="テンション"
        value={e.tension}
        onChange={(v) => set({ tension: v })}
        columns={5}
        options={C.TENSION_OPTIONS.map((t) => ({ value: t.id, label: t.label, sub: t.id === 'none' ? undefined : `×${t.factor}` }))}
      />

      <Segmented
        label={`ゾーン（自分）${job.zone && job.zone !== 'rate' ? `：${job.label}のボーナス込み` : ''}`}
        {...onOff(e.zone, 'ゾーン中')}
        onChange={(v) => set({ zone: v === 'on' })}
      />
      <div>
        <div className="mb-1 text-sm font-medium text-slate-700">ゾーン中の味方（職業ボーナス）</div>
        <div className="grid grid-cols-3 gap-1.5">
          <Toggle on={e.allyZoneSkill} onChange={(v) => set({ allyZoneSkill: v })} label="スキルダメ" sub="+45%" />
          <Toggle on={e.allyZoneElement} onChange={(v) => set({ allyZoneElement: v })} label="全属性" sub="+45%" />
          <Toggle on={e.allyZoneCrit} onChange={(v) => set({ allyZoneCrit: v })} label="会心・暴走" sub="+69%" />
        </div>
        <p className="mt-1 text-[11px] text-slate-500">
          スキルダメ：ゴッドハンド・ドラゴン・時渡り・バトマス・スパスタ／全属性：魔剣士・天地雷鳴・魔弾・魔法戦士／会心・暴走：大魔道士・魔人・海賊・まもマス
        </p>
      </div>

      <p className="rounded-xl bg-indigo-50 p-2 text-xs text-indigo-900">
        {scale.factor === 1
          ? '装備・こころの「+○%」の効果はそのまま使われます。'
          : `装備・こころの「+○%」の効果（斬撃・体技/呪文/ブレス、属性、系統、会心ダメージ）が ×${scale.factor} になります（${scale.label}）。`}
        {e.zone && e.tension !== 'none' && ' テンションとゾーンは重ならず、高い方だけが使われます。'}
      </p>

      {physical && <Segmented label="直撃（敵の守備力を無視）" {...onOff(e.direct, '直撃')} onChange={(v) => set({ direct: v === 'on' })} />}

      <Segmented<CritKind>
        label={state.attackType === 'spell' ? '魔力の暴走' : '会心の一撃'}
        value={e.critKind}
        onChange={(v) => set({ critKind: v })}
        options={[
          { value: 'none', label: 'なし' },
          { value: 'crit', label: word },
          { value: 'super', label: `超${word}`, sub: `×${C.SUPER_CRIT_MULTIPLIER}` },
        ]}
      />
      {e.critKind !== 'none' && (
        <>
          {e.critKind === 'crit' && (
            <Segmented
              label="スキルの対象"
              value={e.critTarget}
              onChange={(v) => set({ critTarget: v })}
              options={[
                { value: 'single', label: '単体1回', sub: `×${C.CRIT_MULTIPLIER_SINGLE}` },
                { value: 'multi', label: '全体・多段', sub: `平均×${C.CRIT_MULTIPLIER_MULTI}` },
              ]}
            />
          )}
          <NumberField
            label={`${word}ダメージ+（装備・こころの合計）`}
            value={e.critDamagePct}
            onChange={(v) => set({ critDamagePct: v })}
            suffix="%"
            help={`${word}の倍率に足し算されます（1.6倍＋5% → 1.65倍）。テンション・ゾーンで増えます`}
          />
          <Segmented
            label="補助効果「会心ダメージアップ」"
            value={e.critUpStage}
            onChange={(v) => set({ critUpStage: v })}
            options={C.CRIT_UP_FACTORS.map((f, s) => ({ value: s, label: s === 0 ? 'なし' : `${s}段階`, sub: s === 0 ? undefined : `×${f}` }))}
          />
        </>
      )}

      <JobTraits state={state} set={set} />

      <NumberField
        label="そのほかの職業特性など（別枠の与ダメ増加）"
        value={e.otherTraitPct}
        onChange={(v) => set({ otherTraitPct: v })}
        suffix="%"
        help="ここにない特性（剣魔合一・魔響の詠唱・天地雷鳴士や時渡りの剣士の特性など）の効果が分かれば入れてください。10なら×1.1"
      />
    </Section>
  )
}

/** 職業ごとの固有特性（2で選んだ職業のものだけ出す） */
function JobTraits({ state, set }: { state: AppState; set: (p: Partial<BattleEffects>) => void }) {
  const e = state.effects
  const physical = state.attackType === 'slash' || state.attackType === 'martial'
  const label = C.jobOption(e.job).label
  const box = (children: React.ReactNode) => (
    <div className="space-y-3 rounded-xl border border-slate-200 p-3">
      <div className="text-sm font-bold text-slate-700">職業固有特性（{label}）</div>
      {children}
    </div>
  )

  switch (e.job) {
    case 'makenshi':
      return box(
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
        </>,
      )
    case 'godhand':
      return box(
        <>
          {!physical && <p className="text-xs text-amber-800">ゴッドレイジ・騎士道精神は斬撃・体技のときだけ計算に入ります。</p>}
          <Segmented label={`ゴッドレイジ（斬撃・体技ダメージ+${C.GOD_RAGE_SLASH_MARTIAL_PCT}%）`} {...onOff(e.godRage)} onChange={(v) => set({ godRage: v === 'on' })} />
          {e.godRage && (
            <NumberField
              label="レイジ威力の上乗せ（こころ道・こころ）"
              value={e.godRageBonusPct}
              onChange={(v) => set({ godRageBonusPct: v })}
              suffix="%"
              help="こころ道の「レイジの威力+○%」とこころの分の合計（こころ道は最大+75%、こころ+25%）"
            />
          )}
          <Segmented
            label="騎士道精神（斬撃・体技ダメージに足す）"
            value={e.kishidouStage}
            onChange={(v) => set({ kishidouStage: v })}
            options={stageOptions(C.KISHIDOU_SLASH_MARTIAL_PCT.length - 1, (s) => `+${C.KISHIDOU_SLASH_MARTIAL_PCT[s]}%`)}
          />
        </>,
      )
    case 'battleMaster':
      return box(
        <>
          <Segmented
            label="怒り・激怒（斬撃・体技・ブレス）"
            value={e.rage}
            onChange={(v) => set({ rage: v })}
            options={[
              { value: 'none', label: 'なし' },
              { value: 'ikari', label: '怒り', sub: `×${C.RAGE_FACTORS.ikari}` },
              { value: 'gekido', label: '激怒', sub: `×${C.RAGE_FACTORS.gekido}` },
            ]}
          />
          <Segmented label={`戦鬼解放（×${C.SENKI_KAIHO_FACTOR}）`} {...onOff(e.senkiKaiho)} onChange={(v) => set({ senkiKaiho: v === 'on' })} />
        </>,
      )
    case 'daimadoushi':
      return box(
        <>
          <Segmented
            label="フォースブレイク（属性付きの攻撃に掛け算）"
            value={e.forceBreakStage}
            onChange={(v) => set({ forceBreakStage: v })}
            options={stageOptions(C.FORCE_BREAK_FACTORS.length - 1, (s) => `×${C.FORCE_BREAK_FACTORS[s]}`)}
          />
          <p className="text-xs text-slate-500">呪文威力アップは4の「攻撃魔力アップ」で入れてください。</p>
        </>,
      )
    case 'majin':
      return box(
        <>
          <Segmented label="根絶やしマインド（系統ダメージ+60%）" {...onOff(e.nedayashiMind)} onChange={(v) => set({ nedayashiMind: v === 'on' })} />
          {e.nedayashiMind && (
            <Segmented
              label="こころ道「根絶やしマインドの系統ダメージ倍率」"
              value={e.nedayashiBonusPct}
              onChange={(v) => set({ nedayashiBonusPct: v })}
              options={kokoroOptions([0, 60, 120])}
            />
          )}
          <Segmented label="根絶やし（固有スキル・系統ダメージ+300%）" {...onOff(e.nedayashiSkill, '使用後')} onChange={(v) => set({ nedayashiSkill: v === 'on' })} />
          <Segmented
            label="痛恨の一撃（会心+50%／超会心+100%）"
            {...onOff(e.tsukon, 'あり')}
            onChange={(v) => set({ tsukon: v === 'on' })}
          />
          {e.tsukon && (
            <Segmented
              label="こころ道「痛恨の一撃の会心ダメージ倍率」（Lv20・Lv40の道の合計）"
              value={e.tsukonBonusPct}
              onChange={(v) => set({ tsukonBonusPct: v })}
              columns={6}
              options={kokoroOptions([0, 15, 25, 30, 40, 50])}
            />
          )}
          {e.tsukon && e.critKind === 'none' && <p className="text-xs text-amber-800">痛恨の一撃は、上の「会心の一撃」を選んだときだけ計算に入ります。</p>}
        </>,
      )
    case 'dragon':
      return box(
        <>
          <Segmented
            label="竜の血（攻撃力アップ）"
            value={e.ryuNoChiStage}
            onChange={(v) => set({ ryuNoChiStage: v })}
            columns={6}
            options={C.RYU_NO_CHI_ATTACK_PCT.map((p, s) => ({ value: s, label: s === 0 ? 'なし' : String(s), sub: p ? `+${p}%` : undefined }))}
          />
          <Segmented
            label={`飢餓（斬撃・体技・ブレス+${C.KIGA_PCT[Math.min(e.ryuNoChiStage, C.KIGA_PCT.length - 1)]}%）`}
            {...onOff(e.kiga)}
            onChange={(v) => set({ kiga: v === 'on' })}
          />
          <Segmented label="ドラゴニックバースト" {...onOff(e.dragonicBurst, '使う')} onChange={(v) => set({ dragonicBurst: v === 'on' })} />
          {e.dragonicBurst && (
            <NumberField
              label="自分以外の味方の残りHP"
              value={e.burstAllyHpPct}
              onChange={(v) => set({ burstAllyHpPct: v })}
              suffix="%"
              help={`斬撃・体技・ブレス +${C.DRAGONIC_BURST_BASE_PCT}% ＋ 残りHP×${C.DRAGONIC_BURST_PER_HP_PCT}%（最大+350%）`}
            />
          )}
        </>,
      )
    case 'none':
      return <p className="text-xs text-slate-500">職業固有特性は、2で職業を選ぶと出てきます。</p>
    default:
      return (
        <p className="text-xs text-slate-500">
          {label}の職業固有特性は、効き方が確認できていないためまだ選べません。分かる場合は下の「そのほか」欄に入れてください。
        </p>
      )
  }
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
      <span>
        {on ? '✓ ' : ''}
        {label}
      </span>
      <span className={'text-[11px] ' + (on ? 'text-indigo-100' : 'text-slate-500')}>{sub}</span>
    </button>
  )
}
