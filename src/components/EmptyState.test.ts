import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { BODY_COPY } from '../themes/body/copy'
import { CHASE_COPY } from '../themes/chase/copy'
import { LAB_COPY } from '../themes/lab/copy'
import { NUMBER_COPY } from '../themes/number/copy'
import { ROADWORK_COPY } from '../themes/roadwork/copy'
import { EmptyState } from './EmptyState'

vi.mock('./emptyState.css', () => ({}))

const render = (props: ComponentProps<typeof EmptyState>) =>
  renderToStaticMarkup(createElement(MemoryRouter, null, createElement(EmptyState, props)))

const base = { art: 'barbell', title: 'Nothing yet', line: 'Add one.' } as const

describe('EmptyState', () => {
  it('shows a hidden drawing, a headline and a line, with no control when there is no action', () => {
    const html = render(base)
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"/)
    expect(html).toContain('Nothing yet</h2>')
    expect(html).toContain('Add one.')
    expect(html).not.toContain('<button')
    expect(html).not.toContain('<a ')
  })

  it('renders one button, or one link, for its action', () => {
    const button = render({ ...base, action: { label: 'Add', onClick: () => {} } })
    expect(button.match(/<button/g)).toHaveLength(1)
    const link = render({ ...base, action: { label: 'Go', to: '/workout' } })
    expect(link).toContain('href="/workout"')
    expect(link).not.toContain('<button')
  })

  it('has plain copy for every empty screen in every copy dictionary', () => {
    for (const copy of [LAB_COPY, BODY_COPY, NUMBER_COPY, ROADWORK_COPY, CHASE_COPY]) {
      expect(Object.keys(copy.empty)).toEqual(Object.keys(LAB_COPY.empty))
      for (const e of Object.values(copy.empty)) {
        expect(e.title).toBeTruthy()
        expect(e.line).toBeTruthy()
      }
    }
    expect(JSON.stringify(LAB_COPY.empty)).not.toContain('!')
  })
})
