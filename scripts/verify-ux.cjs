'use strict'
// Requires Playwright. Run after building with node scripts/verify-ux.cjs [browser].
const { strict: assert } = require('node:assert')
const { pathToFileURL } = require('node:url')
const path = require('node:path')
const { chromium, firefox, webkit } = require('playwright')
const engine = process.argv[2] || 'chromium'
const sizes = [[1360, 900], [390, 844]]
const entry = path.resolve(__dirname, '..', 'dist', 'index.html')

async function run() {
  const browser = await ({ chromium, firefox, webkit })[engine].launch()
  try {
    for (const [width, height] of sizes) {
      for (const language of ['ja-JP', 'en-US']) {
        const touch = width < 1000
        const context = await browser.newContext({
          viewport: { width, height }, hasTouch: touch, locale: language,
          isMobile: touch && engine !== 'firefox', reducedMotion: 'reduce',
        })
        try {
          const page = await context.newPage()
          page.setDefaultTimeout(13000)
          const issues = []
          page.on('pageerror', e => issues.push(e.message))
          await page.goto(pathToFileURL(entry).href, { waitUntil: 'load' })
          const get = s => page.locator(s).first()
          const press = item => touch ? item.tap() : item.click()
          const lang = get('[data-bk-action="language"]:visible')
          await lang.waitFor({ state: 'visible' })
          if (!(await page.locator('html').getAttribute('lang')).startsWith(language.slice(0, 2))) {
            await press(lang)
          }
          await page.waitForTimeout(320)
          assert((await page.locator('html').getAttribute('lang')).startsWith(language.slice(0, 2)))
          const zone = get('#dropZone')
          assert(await zone.evaluate(el => el instanceof HTMLButtonElement && el.type === 'button'))
          assert(await get('#fileInput').evaluate(el => el.hidden && !el.closest('button')))
          const button = page.getByRole('button', { name: await get('#dropTitle').innerText() }).first()
          assert.equal(await button.getAttribute('id'), 'dropZone')
          const choices = []
          page.on('filechooser', chooser => choices.push(chooser))
          for (const key of ['Enter', 'Space', 'pointer']) {
            await zone.focus()
            const before = choices.length
            const event = page.waitForEvent('filechooser')
            if (key === 'pointer') await press(zone)
            else await zone.press(key)
            const choice = await event
            assert.equal(await choice.element().getAttribute('id'), 'fileInput')
            await choice.setFiles([])
            await page.waitForTimeout(170)
            assert.equal(choices.length, before + 1)
            if (key !== 'pointer') assert(await zone.evaluate(el => document.activeElement === el))
          }
          assert.deepEqual(issues, [])
          console.log('PASS', engine, width, height, language)
        } finally {
          await context.close()
        }
      }
    }
  } finally {
    await browser.close()
  }
}

run().catch(error => {
  console.error(error)
  process.exitCode = 1
})
