// スクショの読み取り結果を表示する（手元での確認用）
//   npm run screenshot:check -- <スクショのパス>
import { createNodeOcr, loadPng } from './nodeOcr'
import { readBossScreenshot } from '../src/lib/screenshot/readBossScreenshot'

const path = process.argv[2]
if (!path) {
  console.error('使い方: npm run screenshot:check -- <スクショ(PNG)のパス>')
  process.exit(1)
}
const ocr = await createNodeOcr()
try {
  const { icons: _icons, ...reading } = await readBossScreenshot(loadPng(path), ocr)
  console.log(JSON.stringify(reading, null, 2))
} finally {
  await ocr.terminate()
}
