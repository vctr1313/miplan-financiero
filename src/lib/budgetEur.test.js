import { buildCycles, calcPotBalance, calcCycleStats, catBudget, effectivePct } from './finance'

// A budget typed in € must be exactly those euros every cycle, whatever
// the nómina was. Before, it was stored as a % of the salary in Ajustes
// and applied to each real nómina: Transporte at "100 €/mes" received
// 99,79 € in the cycle opened by a 2.067,52 € nómina.
const tx = (id, type, amount, date, extra = {}) => ({ id, type, amount, date, created_at: `${date}T10:00:00Z`, ...extra })
const profileSalary = 2072.00
const pctFor100 = Math.round(100 / profileSalary * 100 * 1e8) / 1e8

const transactions = [
  tx('s1', 'income', 1595.48, '2026-10-30', { is_salary: true }),
  tx('s2', 'income', 2067.52, '2026-11-30', { is_salary: true }),
  tx('e1', 'expense', 73.14, '2026-11-10', { category_id: 'tr' }),
]
const now = new Date(2026, 11, 1, 14)
beforeAll(() => { jest.useFakeTimers(); jest.setSystemTime(now) })
afterAll(() => jest.useRealTimers())

const balance = (category, pctHistory = []) =>
  calcPotBalance({ category, salary: profileSalary, cycles: buildCycles(transactions), transactions, pctHistory, asOfDate: now })

it('reproduces the old drift: a % budget follows each real nómina', () => {
  const pctOnly = { id: 'tr', type: 'pot', user_pct: pctFor100 }
  // 1595,48 × 4,826% + 2067,52 × 4,826% − 73,14 — not 26,86 + 100
  expect(balance(pctOnly)).toBeCloseTo((1595.48 + 2067.52) * pctFor100 / 100 - 73.14, 6)
})

it('a € budget adds exactly its euros each cycle', () => {
  const fixed = { id: 'tr', type: 'pot', user_pct: pctFor100, budget_eur: 100 }
  expect(balance(fixed)).toBeCloseTo(100 + 100 - 73.14, 6)
})

it('switching to € (the migration) keeps closed cycles and fixes the one in progress', () => {
  const category = { id: 'tr', type: 'pot', user_pct: pctFor100, budget_eur: 100 }
  const pctHistory = [
    { category_id: 'tr', user_pct: pctFor100, budget_eur: null, effective_from: '2026-10-01T10:00:00Z' },
    { category_id: 'tr', user_pct: pctFor100, budget_eur: 100, effective_from: '2026-12-01T12:00:00Z' },
  ]
  const closed = 1595.48 * pctFor100 / 100 - 73.14
  expect(balance(category, pctHistory)).toBeCloseTo(closed + 100, 6)
})

it('setting a % again goes back to following the nómina', () => {
  const pctHistory = [{ category_id: 'tr', user_pct: 5, budget_eur: null, effective_from: '2026-10-01T10:00:00Z' }]
  expect(catBudget({ id: 'tr', user_pct: 5, budget_eur: null }, 2067.52, pctHistory, now)).toBeCloseTo(103.376, 6)
})

it('budgets, % and saving totals read the € amount', () => {
  const cats = [
    { id: 'a', type: 'saving', user_pct: 10, budget_eur: 300 },
    { id: 'b', type: 'saving', user_pct: 5, budget_eur: null },
    { id: 'c', type: 'normal', user_pct: 3, budget_eur: '45.50' },
  ]
  expect(catBudget(cats[2], 2000)).toBe(45.5)
  expect(effectivePct(cats[0], 2000)).toBe(15)
  expect(effectivePct(cats[1], 2000)).toBe(5)
  expect(effectivePct(cats[0], 0)).toBe(0)
  const cycle = buildCycles(transactions)[1]
  expect(calcCycleStats({ transactions, cycle, categories: cats, salary: 2000, fixedExpenses: [] }).savingAmt).toBe(300 + 100)
})
