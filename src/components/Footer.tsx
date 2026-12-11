export function Footer({ onReset }: { onReset: () => void }) {
  return (
    <footer className="space-y-3 px-2 pt-2 pb-28 text-center text-xs text-slate-500">
      <button
        type="button"
        onClick={() => {
          if (confirm('入力内容をすべて初期値に戻しますか？')) onReset()
        }}
        className="h-11 rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-600"
      >
        入力をリセット
      </button>
      <p>
        このアプリは個人が作成した<strong>非公式のファンツール</strong>です。
        株式会社スクウェア・エニックス、および「ドラゴンクエストウォーク」公式とは一切関係ありません。
      </p>
      <p>計算式・データは攻略サイト（みんドラ 9db.jp ほか）の検証情報を参考にしています。</p>
      <p>
        <a href="#admin" className="text-slate-400 underline">
          メガモン情報の入力（管理用）
        </a>
      </p>
    </footer>
  )
}
