import { chromium } from 'playwright'

const PORT = process.env.PORT || '5177'
const url = `http://localhost:${PORT}/`

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage()

const logs = []
page.on('console', (msg) => logs.push(`[${msg.type()}] ${msg.text()}`))
page.on('pageerror', (err) => logs.push(`[pageerror] ${err.message}`))

await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 })
await page.waitForTimeout(90000)

const text = await page.textContent('body')
const hasModelError = text?.includes('Model failed to load')
const hasLive = text?.includes('LIVE')

console.log('Model error visible:', hasModelError)
console.log('LIVE badge visible:', hasLive)
console.log('--- errors ---')
for (const line of logs.filter((l) => /model|onnx|error|fail/i.test(l))) {
  console.log(line)
}

await browser.close()
