import { rubber } from './transitions'
import { applyOrder } from './useDragReorder'

describe('rubber (elastic resistance)', () => {
  it('starts at 0 and grows, but always less than the finger travel', () => {
    expect(rubber(0, 100)).toBe(0)
    const a = rubber(50, 100), b = rubber(150, 100)
    expect(a).toBeGreaterThan(0)
    expect(a).toBeLessThan(50)
    expect(b).toBeGreaterThan(a)
    expect(b).toBeLessThan(150)
  })
  it('never goes past the stiffness size however far you pull', () => {
    expect(rubber(100000, 96)).toBeLessThan(96)
  })
})

describe('applyOrder (saved pot order)', () => {
  const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }]
  it('follows the saved ids', () => {
    expect(applyOrder(list, ['c', 'a', 'd', 'b']).map(x => x.id)).toEqual(['c', 'a', 'd', 'b'])
  })
  it('keeps new items after the ordered ones, in their usual order', () => {
    expect(applyOrder(list, ['d', 'b']).map(x => x.id)).toEqual(['d', 'b', 'a', 'c'])
  })
  it('ignores ids that no longer exist and works with nothing saved', () => {
    expect(applyOrder(list, ['zz', 'c']).map(x => x.id)).toEqual(['c', 'a', 'b', 'd'])
    expect(applyOrder(list, []).map(x => x.id)).toEqual(['a', 'b', 'c', 'd'])
  })
})
