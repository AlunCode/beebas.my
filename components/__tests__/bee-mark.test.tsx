/**
 * <BeeMark /> — the Beebas bee logo mark replacing the 🐝 emoji in UI.
 * Rendered with react-dom/server (vitest environment is node).
 */
import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { BeeMark } from '@/components/bee-mark'

describe('<BeeMark />', () => {
  it('renders the transparent bee asset with alt text', () => {
    const html = renderToStaticMarkup(<BeeMark />)
    // next/image URL-encodes the src (?url=%2Fbee.png), so match the name.
    expect(html).toContain('bee.png')
    expect(html).toContain('alt="Beebas"')
  })

  it('accepts a className for sizing inside logo circles', () => {
    const html = renderToStaticMarkup(<BeeMark className="h-5 w-5" />)
    expect(html).toContain('h-5 w-5')
  })

  it('keeps aspect ratio handling (object-contain) so the bee is never squashed', () => {
    const html = renderToStaticMarkup(<BeeMark />)
    expect(html).toContain('object-contain')
  })
})