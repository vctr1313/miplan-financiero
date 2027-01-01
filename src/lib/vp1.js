import { catBudget, calcPotBalance } from './finance'

// Figures for "Vista personalizada 1" (src/pages/VistaPersonalizada1.jsx),
// read from the same lib/finance functions as the classic Resumen.

// What each spending category has this cycle. Pots carry money over,
// so their limit is what was available when the cycle began (balance
// + what's been spent since) and what's left is the balance itself --
// the same reading as the classic Resumen's bars.
export const categoryRows = ({ categories, stats, salary, cycles, transactions, pctHistory }) =>
  categories.filter(c => c.type !== 'saving').map(c => {
    const spent = stats.spendByCat[c.id] || 0
    if (c.type === 'pot') {
      const balance = calcPotBalance({ category: c, salary, cycles, transactions, pctHistory })
      const limit = Math.max(0, balance + spent)
      const pct = limit > 0 ? spent / limit * 100 : (balance < 0 ? 100 : 0)
      return { c, spent, limit, left: balance, pct: balance < 0 ? Math.max(pct, 101) : pct }
    }
    const limit = catBudget(c, salary)
    return { c, spent, limit, left: limit - spent, pct: limit > 0 ? spent / limit * 100 : (spent > 0 ? 101 : 0) }
  })

// Past 80 % of the limit: amber; past it: soft red.
export const toneFor = (pct) => (pct > 100 ? 'over' : pct > 80 ? 'warn' : '')
