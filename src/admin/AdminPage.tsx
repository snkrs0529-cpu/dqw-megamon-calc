// 管理用：攻略サイトのページを見ながらメガモン情報を手入力し、megamons.json 用のJSONを作る画面
// （みんドラは利用規約で自動取得が禁止されているため、自動取得の代わりにこの画面を使う。README参照）
import { useMemo, useState, type ReactNode } from 'react'
import { useLocalStorage } from '../hooks/useLocalStorage'
import {
  RESIST_SYMBOLS,
  applyScreenshot,
  buildMegamon,
  emptyBattle,
  emptyForm,
  formFromMegamon,
  mergeIntoFile,
  todayJst,
  type BattleForm,
  type MegamonForm,
} from '../lib/admin/megamonForm'
import { ATTACK_TYPE_KEYS, ATTACK_TYPE_LABELS, ELEMENT_KEYS, ELEMENT_LABELS } from '../lib/data/megamonSchema'
import { rawMegamonFile } from '../lib/data/megamons'
import type { ResistSymbol } from '../lib/damage/types'
import { Section, Segmented, SelectField } from '../components/ui'
import { fileToImage, getBrowserOcr } from '../lib/screenshot/browserOcr'
import { ScreenshotReadError, readBossScreenshot } from '../lib/screenshot/readBossScreenshot'

/** GitHub 上で data/megamons.json を編集する画面 */
const GITHUB_EDIT_URL = 'https://github.com/snkrs0529-cpu/dqw-megamon-calc/edit/main/data/megamons.json'
const DRAFT_KEY = 'dqw-megamon-calc:admin-draft:v1'

const inputClass =
  'h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none'

export function AdminPage() {
  const [form, setForm] = useLocalStorage<MegamonForm>(DRAFT_KEY, emptyForm(todayJst()))
  const result = useMemo(() => buildMegamon(form), [form])
  const existing = rawMegamonFile.megamons

  const set = (p: Partial<MegamonForm>) => setForm((f) => ({ ...f, ...p }))
  const setBattle = (i: number, p: Partial<BattleForm>) =>
    setForm((f) => ({ ...f, battles: f.battles.map((b, j) => (j === i ? { ...b, ...p } : b)) }))

  const errors = result.issues.filter((i) => i.level === 'error')
  const warnings = result.issues.filter((i) => i.level === 'warning')

  return (
    <>
      <header className="bg-slate-800 px-4 py-3 text-white">
        <a href="#" className="text-xs text-slate-300 underline">
          ← 計算画面に戻る
        </a>
        <h1 className="text-lg font-bold">メガモン情報の入力（管理用）</h1>
        <p className="text-xs text-slate-300">攻略サイトのページを見ながら入力すると、データ用のJSONができます</p>
      </header>

      <main className="mx-auto max-w-md space-y-3 p-3 pb-10">
        <Section step={1} title="何を入力する？">
          <SelectField
            label="読み込み"
            value=""
            onChange={(v) => {
              if (v === '__new') {
                if (confirm('入力中の内容を消して、新しく入力しますか？')) setForm(emptyForm(todayJst()))
                return
              }
              const m = existing.find((x) => x.id === v)
              if (m && confirm(`「${m.name}」のデータを読み込みますか？（入力中の内容は消えます）`))
                setForm({ ...formFromMegamon(m), updatedAt: todayJst() })
            }}
            options={[
              { value: '', label: '選んでください' },
              { value: '__new', label: '＋ 新しいメガモンを入力する' },
              ...existing.map((m) => ({ value: m.id, label: `登録済み：${m.name} を直す` })),
            ]}
          />
          <p className="text-xs text-slate-500">入力中の内容はこの端末に自動で保存されます。</p>
        </Section>

        <Section step={2} title="メガモン全体">
          <TextField label="メガモン名" value={form.name} onChange={(v) => set({ name: v })} placeholder="例: 夢幻の魔王ムドー" />
          <TextField
            label="メガモンID（半角英小文字・数字・ハイフン）"
            value={form.id}
            onChange={(v) => set({ id: v })}
            placeholder="例: mugen-no-maou-mudo"
            help="データの見分けに使う名前です。登録済みと同じIDにすると、そのメガモンを置き換えます。"
          />
          <TextField label="イベント名" value={form.eventName} onChange={(v) => set({ eventName: v })} placeholder="例: ドラクエ6 ReWALK" />
          <TextField
            label="出典URL（見ているページ）"
            value={form.sourceUrl}
            onChange={(v) => set({ sourceUrl: v })}
            placeholder="https://9db.jp/dqwalk/data/…"
            type="url"
            after={
              /^https?:\/\//.test(form.sourceUrl) && (
                <a href={form.sourceUrl} target="_blank" rel="noreferrer" className="text-xs text-indigo-600 underline">
                  ページを開く
                </a>
              )
            }
          />
          <TextField label="確認日" value={form.updatedAt} onChange={(v) => set({ updatedAt: v })} type="date" />
          <Segmented
            label="2連戦？"
            value={form.twoBattles ? 'yes' : 'no'}
            onChange={(v) => {
              const two = v === 'yes'
              setForm((f) => {
                const battles = [...f.battles]
                if (two && !battles.some((b) => b.battle === 2)) battles.push(emptyBattle(2))
                if (!two) return { ...f, twoBattles: false, battles: battles.map((b) => ({ ...b, battle: 1 as const })) }
                return { ...f, twoBattles: true, battles }
              })
            }}
            options={[
              { value: 'no', label: '1戦だけ' },
              { value: 'yes', label: '2連戦' },
            ]}
          />
        </Section>

        {form.battles.map((b, i) => (
          <BattleCard
            key={i}
            step={3 + i}
            battle={b}
            twoBattles={form.twoBattles}
            canRemove={form.battles.length > 1}
            onChange={(p) => setBattle(i, p)}
            onReplace={(nb) => setForm((f) => ({ ...f, battles: f.battles.map((x, j) => (j === i ? nb : x)) }))}
            onRemove={() => {
              if (confirm(`「${b.name || `${i + 1}体目`}」を消しますか？`))
                setForm((f) => ({ ...f, battles: f.battles.filter((_, j) => j !== i) }))
            }}
          />
        ))}
        <button
          type="button"
          onClick={() => setForm((f) => ({ ...f, battles: [...f.battles, emptyBattle(f.twoBattles ? 2 : 1)] }))}
          className="h-11 w-full rounded-xl border border-dashed border-slate-400 bg-white text-sm text-slate-600"
        >
          ＋ 相手を追加（同じ戦闘に複数いるとき）
        </button>

        <Section step={3 + form.battles.length} title="チェック結果">
          {errors.length === 0 && warnings.length === 0 && <p className="text-sm text-emerald-700">問題ありません。</p>}
          {errors.length > 0 && (
            <IssueList tone="error" title={`未入力・入力ミス（${errors.length}件）：直すまでJSONは作られません`} items={errors} />
          )}
          {warnings.length > 0 && (
            <IssueList
              tone="warning"
              title={`要確認（${warnings.length}件）：JSONは作られますが、アプリに「要確認」と表示されます`}
              items={warnings}
            />
          )}
        </Section>

        {result.json && <Output json={result.json} />}
      </main>
    </>
  )
}

function BattleCard({
  step,
  battle: b,
  twoBattles,
  canRemove,
  onChange,
  onReplace,
  onRemove,
}: {
  step: number
  battle: BattleForm
  twoBattles: boolean
  canRemove: boolean
  onChange: (p: Partial<BattleForm>) => void
  onReplace: (b: BattleForm) => void
  onRemove: () => void
}) {
  return (
    <Section step={step} title={`${b.battle}戦目の相手${b.name ? `：${b.name}` : ''}`}>
      <ScreenshotReader onRead={(r) => onReplace(applyScreenshot(b, r))} />
      {twoBattles && (
        <Segmented
          label="何戦目？"
          value={b.battle}
          onChange={(v) => onChange({ battle: v })}
          options={[
            { value: 1, label: '1戦目' },
            { value: 2, label: '2戦目' },
          ]}
        />
      )}
      <TextField label="名前" value={b.name} onChange={(v) => onChange({ name: v })} placeholder="例: デュラン" />
      <TextField label="ID（半角英小文字・数字・ハイフン）" value={b.id} onChange={(v) => onChange({ id: v })} placeholder="例: duran" />
      <TextField label="系統" value={b.family} onChange={(v) => onChange({ family: v })} placeholder="例: 悪魔系" />
      <div className="grid grid-cols-2 gap-2">
        <TextField label="最大HP" value={b.maxHp} onChange={(v) => onChange({ maxHp: v })} placeholder="例: 260万" inputMode="numeric" />
        <TextField label="守備力（不明なら空欄）" value={b.defense} onChange={(v) => onChange({ defense: v })} placeholder="例: 2060" inputMode="numeric" />
      </div>

      <ResistTable
        title="攻撃の種類ごとの耐性"
        keys={ATTACK_TYPE_KEYS}
        labels={ATTACK_TYPE_LABELS}
        symbols={b.attackTypeResist}
        mults={b.attackTypeMultipliers}
        onSymbol={(k, v) => onChange({ attackTypeResist: { ...b.attackTypeResist, [k]: v } })}
        onMult={(k, v) => onChange({ attackTypeMultipliers: { ...b.attackTypeMultipliers, [k]: v } })}
      />
      <ResistTable
        title="属性耐性"
        keys={ELEMENT_KEYS}
        labels={ELEMENT_LABELS}
        symbols={b.elementResist}
        mults={b.elementMultipliers}
        onSymbol={(k, v) => onChange({ elementResist: { ...b.elementResist, [k]: v } })}
        onMult={(k, v) => onChange({ elementMultipliers: { ...b.elementMultipliers, [k]: v } })}
      />

      {canRemove && (
        <button type="button" onClick={onRemove} className="text-sm text-red-600 underline">
          この相手を消す
        </button>
      )}
    </Section>
  )
}

type ReadState = { kind: 'idle' } | { kind: 'busy'; msg: string } | { kind: 'done'; notes: string[] } | { kind: 'error'; msg: string }

/** 「スクショから読み取る」ボタン。読み取った値を入力欄に入れる */
function ScreenshotReader({ onRead }: { onRead: (r: Parameters<typeof applyScreenshot>[1]) => void }) {
  const [state, setState] = useState<ReadState>({ kind: 'idle' })
  const busy = state.kind === 'busy'

  const handle = async (file: File | undefined) => {
    if (!file) return
    try {
      setState({ kind: 'busy', msg: '画像を読み込み中…' })
      const img = await fileToImage(file)
      const ocr = await getBrowserOcr((msg) => setState({ kind: 'busy', msg }))
      setState({ kind: 'busy', msg: '読み取り中…（数秒かかります）' })
      const r = await readBossScreenshot(img, ocr)
      onRead(r)
      setState({ kind: 'done', notes: r.notes })
    } catch (e) {
      const msg =
        e instanceof ScreenshotReadError
          ? e.message
          : `読み取りに失敗しました。通信状態を確かめて、もう一度試してください。（${e instanceof Error ? e.message : String(e)}）`
      setState({ kind: 'error', msg })
    }
  }

  return (
    <div className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50 p-3">
      <label
        className={
          'flex h-12 w-full cursor-pointer items-center justify-center rounded-xl text-sm font-bold text-white ' +
          (busy ? 'bg-indigo-300' : 'bg-indigo-600 active:bg-indigo-700')
        }
      >
        {busy ? '読み取り中…' : '📷 スクショから読み取る'}
        <input
          type="file"
          accept="image/*"
          className="hidden"
          disabled={busy}
          onChange={(e) => {
            void handle(e.target.files?.[0])
            e.target.value = '' // 同じ画像をもう一度選べるように
          }}
        />
      </label>
      <p className="text-xs text-slate-600">
        みんドラのボスの画面（画像・HP・耐性の％が入るように）を撮って選んでください。
        <strong>テンションが上がると耐性の％が変わる</strong>ので、テンションなしの画面を使ってください。
      </p>
      {state.kind === 'busy' && <p className="text-xs text-indigo-800">{state.msg}</p>}
      {state.kind === 'error' && <p className="rounded-lg bg-red-50 p-2 text-xs text-red-800">{state.msg}</p>}
      {state.kind === 'done' && (
        <div className="rounded-lg bg-white p-2 text-xs">
          <p className="font-bold text-emerald-700">読み取った値を入れました。下の入力欄とスクショを見比べて確認してください。</p>
          {state.notes.length > 0 && (
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-amber-900">
              {state.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          )}
          <p className="mt-1 text-slate-500">ID（半角英字）は読み取れないので、手で入れてください。</p>
        </div>
      )}
    </div>
  )
}

function ResistTable<K extends string>({
  title,
  keys,
  labels,
  symbols,
  mults,
  onSymbol,
  onMult,
}: {
  title: string
  keys: readonly K[]
  labels: Record<K, string>
  symbols: Record<K, ResistSymbol | ''>
  mults: Record<K, string>
  onSymbol: (k: K, v: ResistSymbol | '') => void
  onMult: (k: K, v: string) => void
}) {
  return (
    <div>
      <div className="mb-1 text-sm font-medium text-slate-700">{title}</div>
      <p className="mb-2 text-xs text-slate-500">記号を選ぶか、倍率（例: 0.5）を入れてください。倍率だけ入れれば記号は自動で決まります。</p>
      <div className="space-y-1.5">
        {keys.map((k) => (
          <div key={k} className="grid grid-cols-[3.5rem_1fr_5.5rem] items-center gap-2">
            <span className="text-sm text-slate-700">{labels[k]}</span>
            <select
              aria-label={`${labels[k]}の記号`}
              value={symbols[k]}
              onChange={(e) => onSymbol(k, e.target.value as ResistSymbol | '')}
              className={inputClass + (symbols[k] === '' && mults[k] === '' ? ' border-red-300 bg-red-50' : '')}
            >
              <option value="">未入力</option>
              {RESIST_SYMBOLS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <input
              aria-label={`${labels[k]}の倍率`}
              value={mults[k]}
              inputMode="decimal"
              placeholder="倍率"
              onChange={(e) => onMult(k, e.target.value)}
              className={inputClass + ' text-right tabular-nums'}
            />
          </div>
        ))}
      </div>
    </div>
  )
}

function TextField({
  label,
  value,
  onChange,
  placeholder,
  help,
  type = 'text',
  inputMode,
  after,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  help?: string
  type?: string
  inputMode?: 'numeric' | 'decimal'
  after?: ReactNode
}) {
  return (
    <label className="block">
      <span className="mb-1 flex items-center justify-between text-sm font-medium text-slate-700">
        {label}
        {after}
      </span>
      <input type={type} value={value} placeholder={placeholder} inputMode={inputMode} onChange={(e) => onChange(e.target.value)} className={inputClass} />
      {help && <span className="mt-1 block text-xs text-slate-500">{help}</span>}
    </label>
  )
}

function IssueList({ tone, title, items }: { tone: 'error' | 'warning'; title: string; items: { where: string; message: string }[] }) {
  const color = tone === 'error' ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-900'
  return (
    <div className={'rounded-xl p-3 text-sm ' + color}>
      <div className="mb-1 font-bold">{title}</div>
      <ul className="list-disc space-y-0.5 pl-5">
        {items.map((it, i) => (
          <li key={i}>
            <span className="font-medium">{it.where}</span>：{it.message}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Output({ json }: { json: Record<string, unknown> }) {
  const [mode, setMode] = useState<'file' | 'one'>('file')
  const [copied, setCopied] = useState(false)
  const merged = mergeIntoFile(rawMegamonFile, json)
  const text = mode === 'file' ? JSON.stringify(merged.file, null, 2) + '\n' : JSON.stringify(json, null, 2)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      alert('コピーできませんでした。下の欄を長押しして全選択→コピーしてください。')
    }
  }
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = mode === 'file' ? 'megamons.json' : `${String(json.id)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="mb-3 text-base font-bold text-slate-800">できあがったJSON</h2>
      <div className="space-y-3">
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'file', label: 'megamons.json 全体', sub: merged.replaced ? '置き換え済み' : '追加済み' },
            { value: 'one', label: 'このメガモンだけ' },
          ]}
        />
        <textarea readOnly value={text} rows={10} className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2 font-mono text-xs" />
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={copy} className="h-11 rounded-xl bg-indigo-600 text-sm font-bold text-white">
            {copied ? 'コピーしました' : 'コピー'}
          </button>
          <button type="button" onClick={download} className="h-11 rounded-xl border border-slate-300 bg-white text-sm text-slate-700">
            ファイルに保存
          </button>
        </div>
        {mode === 'file' && (
          <ol className="list-decimal space-y-1 rounded-xl bg-slate-50 p-3 pl-7 text-xs text-slate-600">
            <li>「コピー」を押す</li>
            <li>
              <a href={GITHUB_EDIT_URL} target="_blank" rel="noreferrer" className="text-indigo-600 underline">
                GitHubの編集画面
              </a>
              を開き、中身を全部消して貼り付ける
            </li>
            <li>「Commit changes」を押すと、数分でアプリに反映されます</li>
          </ol>
        )}
      </div>
    </section>
  )
}
