// Selkeä, "Controls beside the content" and "Depth", in both themes: measured on the page.
import { expect, selectionBar, test } from './app.js'

const style = (locator, name) => locator.evaluate((e, property) => getComputedStyle(e)[property], name)

for (const colorScheme of ['light', 'dark']) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme })

    test('the controls are one surface and the picture lies on another', async ({ editor }) => {
      const properties = editor.locator('[aria-label="Properties"]')
      const controls = await Promise.all([style(editor.locator('header'), 'backgroundColor'), style(properties.locator('..'), 'backgroundColor')])
      expect(new Set(controls).size).toBe(1)
      const behind = await editor.locator('canvas.upper-canvas').evaluate((canvas) => {
        for (let e = canvas.closest('.rounded-md').parentElement; e; e = e.parentElement) {
          const { backgroundColor } = getComputedStyle(e)
          if (backgroundColor !== 'rgba(0, 0, 0, 0)') return backgroundColor
        }
      })
      expect(behind).not.toBe(controls[0])
    })

    test('buttons beside the picture have a fill and no outline', async ({ editor }) => {
      for (const name of ['Save', 'Commands', 'Manage shows…']) {
        const button = editor.getByRole('button', { name, exact: true }).first()
        expect(await style(button, 'borderTopColor'), name).toBe('rgba(0, 0, 0, 0)')
        expect(await style(button, 'backgroundColor'), name).not.toBe(await style(editor.locator('header'), 'backgroundColor'))
      }
    })

    test('only Export and what is selected have the accent colour', async ({ editor }) => {
      const accent = await style(editor.getByRole('button', { name: /^Export \d/ }), 'backgroundColor')
      const others = await editor.locator('button').evaluateAll((buttons, fill) => buttons.filter((b) => getComputedStyle(b).backgroundColor === fill).map((b) => b.textContent), accent)
      expect(others).toEqual(['Export 1920×1080'])
    })

    test('the bar over the selected object has an edge and no shadow', async ({ editor }) => {
      expect(await style(selectionBar(editor), 'boxShadow')).toBe('none')
      expect(await style(selectionBar(editor), 'borderTopWidth')).toBe('1px')
    })
  })
}
