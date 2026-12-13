import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1176, height: 750 } })
  page.on('pageerror', (e) => console.log('error', e.message))
  page.on('console', (m) => console.log(m.text().slice(0, 120)))
  const end = page.waitForEvent('console', (m) =>
    /SW41 .*(done|error)/.test(m.text()),
  )
  await page.goto(
    pathToFileURL(
      resolve(
        import.meta.dirname,
        '../../../../tests/artifacts/renewal44/frameworks/round2/index.html',
      ),
    ).href,
  )
  if (!(await end).text().includes('done')) throw Error('desktop preflight')
} finally {
  await browser.close()
}
