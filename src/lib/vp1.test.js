import { categoryRows, toneFor } from './vp1'
import { buildCycles, calcCycleStats } from './finance'

// The view only re-presents figures from lib/finance; these pin down how
// its pot cards read them.
const tx = (id, type, amount, date, extra = {}) => ({ id, type, amount, date, created_at: `${date}T10:00:00Z`, ...extra })
const transactions = [
  tx('s1', 'income', 2000, '2026-11-30', { is_salary: true }),
  tx('e1', 'expense', 90, '2026-12-05', { category_id: 'ocio' }),
  tx('e2', 'expense', 60, '2026-12-06', { category_id: 'cafe' }),
]
const categories = [
  { id: 'ocio', name: 'Ocio', type: 'pot', user_pct: 5, budget_eur: 100 },
  { id: 'cafe', name: 'Café', type: 'normal', user_pct: 2, budget_eur: 50 },
  { id: 'casa', name: 'Ahorro casa', type: 'saving', user_pct: 10, budget_eur: 300 },
]
beforeAll(() => { jest.useFakeTimers(); jest.setSystemTime(new Date(2026, 11, 10, 12)) })
afterAll(() => jest.useRealTimers())

it('pots: limit is what the cycle started with, left is the balance; savings are left out', () => {
  const cycles = buildCycles(transactions)
  const stats = calcCycleStats({ transactions, cycle: cycles[0], categories, salary: 2000, fixedExpenses: [] })
  const rows = categoryRows({ categories, stats, salary: 2000, cycles, transactions, pctHistory: [] })
  expect(rows.map(r => r.c.id)).toEqual(['ocio', 'cafe'])
  const [ocio, cafe] = rows
  expect(ocio).toMatchObject({ spent: 90, limit: 100, left: 10 })
  expect(Math.round(ocio.pct)).toBe(90)
  expect(cafe).toMatchObject({ spent: 60, limit: 50, left: -10 })
  expect(cafe.pct).toBeGreaterThan(100)
})

it('tints: amber past 80 %, soft red past the limit', () => {
  expect(toneFor(50)).toBe('')
  expect(toneFor(80)).toBe('')
  expect(toneFor(81)).toBe('warn')
  expect(toneFor(100)).toBe('warn')
  expect(toneFor(100.5)).toBe('over')
})
