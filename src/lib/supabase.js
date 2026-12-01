import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.REACT_APP_SUPABASE_URL
const supabaseAnonKey = process.env.REACT_APP_SUPABASE_ANON_KEY

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// ── CHANGE TRACKING ───────────────────────────────────────────
// Every write below records which slice of app state it touched, so
// AppProvider's refresh() can refetch just those instead of reloading
// all eight datasets after every single change (which was noticeably
// slow on phones). Keys match the loaders in App.js.
const dirty = new Set()
export const markDirty = (...keys) => keys.forEach(k => dirty.add(k))
export const takeDirty = () => {
  const keys = [...dirty]
  dirty.clear()
  return keys
}

// ── AUTH ──────────────────────────────────────────────────────
export const signUp = (email, password, name) =>
  supabase.auth.signUp({ email, password, options: { data: { name } } })

export const signIn = (email, password) =>
  supabase.auth.signInWithPassword({ email, password })

export const signInWithGoogle = () =>
  supabase.auth.signInWithOAuth({ provider: 'google' })

export const signOut = () => supabase.auth.signOut()

export const getSession = () => supabase.auth.getSession()

// ── PROFILE ───────────────────────────────────────────────────
export const getProfile = async (userId) => {
  const { data, error } = await supabase
    .from('profiles')
    .select('*, households(*)')
    .eq('id', userId)
    .single()
  if (error) throw error

  // Supabase's PostgREST can return a to-one relation embed as either a
  // single object or a single-element array depending on how it infers
  // the foreign key cardinality. profiles.household_id -> households.id
  // is a clean many-to-one (many profiles per household), which should
  // embed as an object, but in practice this has been observed coming
  // back as [{...}] instead -- silently breaking any `profile.households.x`
  // access without throwing, since `.x` on an array just returns
  // undefined rather than erroring. Normalize defensively here so every
  // caller can safely assume `profile.households` is always either the
  // object or null, never an array.
  if (Array.isArray(data.households)) {
    data.households = data.households[0] || null
  }

  return data
}

export const updateProfile = async (userId, updates) => {
  const { data, error } = await supabase
    .from('profiles')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', userId)
    .select()
    .single()
  if (error) throw error
  markDirty('profile')
  return data
}

// ── PARTNER LINKING ───────────────────────────────────────────
// Each person keeps their own private household (categories,
// transactions, budget, etc. never merge). Linking a partner only
// grants a read-only aggregate summary via get_partner_summary(),
// served through a security definer RPC that never exposes individual
// transaction/category rows -- see supabase_patch_partner_linking.sql.
export const linkPartner = async (inviteCode) => {
  const { data: partnerId, error } = await supabase
    .rpc('link_partner_by_invite_code', { p_invite_code: inviteCode })
  if (error || !partnerId) throw new Error('Código de invitación no válido')
  markDirty('profile', 'partnerSummary')
  return partnerId
}

export const unlinkPartner = async () => {
  const { error } = await supabase.rpc('unlink_partner')
  if (error) throw error
  markDirty('profile', 'partnerSummary')
}

export const getPartnerSummary = async () => {
  const { data, error } = await supabase.rpc('get_partner_summary')
  if (error) throw error
  return data?.[0] || null
}

// ── CATEGORIES ────────────────────────────────────────────────
export const getCategories = async () => {
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .order('sort_order')
  if (error) throw error
  return data
}

export const upsertCategory = async (cat) => {
  const { data, error } = await supabase
    .from('categories')
    .upsert(cat)
    .select()
    .single()
  if (error) throw error
  // Record this as a %-history event too (covers both brand-new
  // categories and edits made through the CategoryModal dialog, which
  // saves through this function rather than updateCategoryPct below)
  // -- see getPctAtDate in lib/finance.js for why every change needs
  // its own timestamped row instead of overwriting a single value.
  await addCategoryPctHistory(data.household_id, data.id, data.user_pct, data.budget_eur ?? null)
  markDirty('categories', 'pctHistory')
  return data
}

export const deleteCategory = async (id) => {
  const { error } = await supabase.from('categories').delete().eq('id', id)
  if (error) throw error
  markDirty('categories', 'pctHistory', 'transactions', 'fixedExpenses')
}

// Setting a % turns the category into a %-of-nómina budget (it follows
// whatever each nómina brings)...
export const updateCategoryPct = async (id, userPct) => {
  const { data, error } = await supabase
    .from('categories')
    .update({ user_pct: userPct, budget_eur: null })
    .eq('id', id)
    .select('household_id')
    .single()
  if (error) throw error
  await addCategoryPctHistory(data.household_id, id, userPct, null)
  markDirty('categories', 'pctHistory')
}

// ...setting euros makes it a fixed amount every cycle. user_pct is kept
// as that amount's share of today's salary, for the views that show %.
export const updateCategoryBudgetEur = async (id, eur, userPct) => {
  const amount = Math.round((Number(eur) || 0) * 100) / 100
  const { data, error } = await supabase
    .from('categories')
    .update({ user_pct: userPct, budget_eur: amount })
    .eq('id', id)
    .select('household_id')
    .single()
  if (error) throw error
  await addCategoryPctHistory(data.household_id, id, userPct, amount)
  markDirty('categories', 'pctHistory')
}

// ── CATEGORY % HISTORY ────────────────────────────────────────
// One row per %-of-salary change, so past cycles/months can be
// judged against what a category's budget actually was at the time
// instead of whatever it's been changed to since (see getPctAtDate /
// calcPotBalance / catBudget in lib/finance.js).
const addCategoryPctHistory = async (householdId, categoryId, userPct, budgetEur = null) => {
  const { error } = await supabase
    .from('category_pct_history')
    .insert({ household_id: householdId, category_id: categoryId, user_pct: userPct, budget_eur: budgetEur })
  if (error) throw error
}

export const getCategoryPctHistory = async () => {
  const { data, error } = await supabase
    .from('category_pct_history')
    .select('*')
    .order('effective_from')
  if (error) throw error
  return data || []
}

// Sets a pot's manual reconciliation point: from openingBalanceDate
// onward, calcPotBalance counts forward from openingBalance instead
// of its full calculated history -- see BalanceReviewModal.jsx.
// opening_balance_set_at records the actual moment of reconciliation
// (separately from openingBalanceDate, the calendar date the user
// says the figure is accurate as of) -- calcPotBalance uses it to
// tell "a transaction that already existed when I reconciled" (stays
// excluded, it's baked into the stated figure) apart from "a
// transaction added afterward, even if backdated" (must still count,
// since the reconciliation couldn't have known about it).
export const setCategoryOpeningBalance = async (id, openingBalance, openingBalanceDate) => {
  const { error } = await supabase
    .from('categories')
    .update({
      opening_balance: openingBalance,
      opening_balance_date: openingBalanceDate,
      opening_balance_set_at: new Date().toISOString(),
    })
    .eq('id', id)
  if (error) throw error
  markDirty('categories')
}

// ── FIXED EXPENSES ────────────────────────────────────────────
export const getFixedExpenses = async () => {
  const { data, error } = await supabase
    .from('fixed_expenses')
    .select('*, categories(name,icon)')
    .order('created_at')
  if (error) throw error
  return data
}

export const addFixedExpense = async (expense) => {
  const { data: { user } } = await supabase.auth.getUser()
  const profile = await getProfile(user.id)
  const { data, error } = await supabase
    .from('fixed_expenses')
    .insert({ ...expense, household_id: profile.household_id })
    .select()
    .single()
  if (error) throw error
  markDirty('fixedExpenses')
  return data
}

export const deleteFixedExpense = async (id) => {
  const { error } = await supabase.from('fixed_expenses').delete().eq('id', id)
  if (error) throw error
  markDirty('fixedExpenses')
}

export const markFixedExpenseCharged = async (id, date) => {
  const { error } = await supabase
    .from('fixed_expenses')
    .update({ last_charged_date: date })
    .eq('id', id)
  if (error) throw error
  markDirty('fixedExpenses')
}

// ── TRANSACTIONS ──────────────────────────────────────────────
export const getTransactions = async ({ startDate, endDate, userId } = {}) => {
  let query = supabase
    .from('transactions')
    .select('*, categories(name,icon,color,type), profiles(name)')
    .order('date', { ascending: false })
    .order('created_at', { ascending: false })

  if (startDate) query = query.gte('date', startDate)
  if (endDate) query = query.lte('date', endDate)
  if (userId) query = query.eq('user_id', userId)

  const { data, error } = await query
  if (error) throw error
  return data
}

export const addTransaction = async (tx) => {
  const { data: { user } } = await supabase.auth.getUser()
  const profile = await getProfile(user.id)
  const { data, error } = await supabase
    .from('transactions')
    .insert({
      ...tx,
      user_id: user.id,
      household_id: profile.household_id
    })
    .select('*, categories(name,icon,color,type)')
    .single()
  if (error) throw error
  markDirty('transactions')
  return data
}

export const deleteTransaction = async (id) => {
  const { error } = await supabase.from('transactions').delete().eq('id', id)
  if (error) throw error
  markDirty('transactions')
}

// Inserts many movements in a few requests (bank import), rather than
// one round trip each. Chunked so a year-long statement doesn't become
// one oversized request.
export const addTransactionsBulk = async (txs) => {
  const { data: { user } } = await supabase.auth.getUser()
  const profile = await getProfile(user.id)
  const inserted = []
  for (let i = 0; i < txs.length; i += 200) {
    const chunk = txs.slice(i, i + 200).map(tx => ({ ...tx, user_id: user.id, household_id: profile.household_id }))
    const { data, error } = await supabase.from('transactions').insert(chunk).select('id')
    if (error) throw error
    inserted.push(...data)
  }
  markDirty('transactions')
  return inserted
}

// Deletes every part of a purchase that was split across categories.
export const deleteSplitGroup = async (groupId) => {
  const { error } = await supabase.from('transactions').delete().eq('split_group', groupId)
  if (error) throw error
  markDirty('transactions')
}

export const updateTransaction = async (id, patch) => {
  const { data, error } = await supabase
    .from('transactions')
    .update(patch)
    .eq('id', id)
    .select('*, categories(name,icon,color,type)')
    .single()
  if (error) throw error
  markDirty('transactions')
  return data
}

// ── SALARY CYCLES ─────────────────────────────────────────────
// Cycle building logic lives in lib/finance.js (buildCycles).
// It consumes the `transactions` array already loaded by AppProvider,
// filtering by `type === 'income' && is_salary === true`.

// ── HOUSE GOAL ────────────────────────────────────────────────
export const getHouseGoal = async () => {
  const { data, error } = await supabase
    .from('house_goals')
    .select('*')
    .single()
  if (error && error.code !== 'PGRST116') throw error
  return data
}

export const updateHouseGoal = async (goal) => {
  const { data, error } = await supabase
    .from('house_goals')
    .upsert({ ...goal, updated_at: new Date().toISOString() })
    .select()
    .single()
  if (error) throw error
  markDirty('houseGoal')
  return data
}

// Atomically increment my_saved and/or invest_saved by a delta amount,
// using Postgres's own column = column + delta arithmetic via an RPC
// instead of fetch-then-write from JS. A plain JS read-modify-write
// here would be vulnerable to a real race condition in this app
// specifically: two household members (e.g. partners) could each
// distribute part of the same paga extra around the same time from
// different devices, and whichever write lands second would silently
// clobber the first instead of both amounts actually accumulating.
export const incrementHouseGoalSavings = async ({ mySavedDelta = 0, investSavedDelta = 0 }) => {
  const { data, error } = await supabase.rpc('increment_house_goal_savings', {
    my_saved_delta: mySavedDelta,
    invest_saved_delta: investSavedDelta,
  })
  if (error) throw error
  markDirty('houseGoal')
  return data
}

// ── SHARED EXPENSES (with the linked partner) ─────────────────
// See supabase_patch_shared_expenses.sql. RLS only ever returns rows
// where the caller is the payer or the debtor.
export const getShared = async () => {
  const [exp, set] = await Promise.all([
    supabase.from('shared_expenses').select('*').order('date', { ascending: false }).order('created_at', { ascending: false }),
    supabase.from('shared_settlements').select('*').order('created_at', { ascending: false }).limit(50),
  ])
  if (exp.error) throw exp.error
  if (set.error) throw set.error
  return { expenses: exp.data || [], settlements: set.data || [] }
}

// Records an expense the caller paid in full, of which `partnerShare`
// is the partner's part. Three writes that must stand or fall together:
// the full expense, the linked "partner's part" transfer that nets it
// out of the caller's budget (same shape as a Bizum reimbursement), and
// the shared record the partner can see. Undone on any failure.
export const addSharedExpense = async ({ expense, partnerShare, partnerId, partnerName }) => {
  const { data: { user } } = await supabase.auth.getUser()
  const created = []
  try {
    const exp = await addTransaction({ ...expense, type: 'expense' })
    created.push(exp.id)
    const share = await addTransaction({
      type: 'transfer',
      amount: partnerShare,
      date: expense.date,
      description: `Parte de ${partnerName || 'tu pareja'}: ${expense.description}`,
      notes: 'Gasto compartido',
      linked_expense_id: exp.id,
      is_salary: false,
    })
    created.push(share.id)
    const { error } = await supabase.from('shared_expenses').insert({
      payer_id: user.id,
      debtor_id: partnerId,
      expense_tx_id: exp.id,
      share_tx_id: share.id,
      description: expense.description,
      date: expense.date,
      total: expense.amount,
      debtor_share: partnerShare,
    })
    if (error) throw error
    markDirty('transactions', 'shared')
    return exp
  } catch (err) {
    // Remove the partner's-part transfer first (it references the expense).
    for (const id of created.reverse()) {
      await supabase.from('transactions').delete().eq('id', id)
    }
    throw err
  }
}

// Marks an expense that's already recorded as shared: adds the
// partner's-part transfer and the shared record, same shape as
// addSharedExpense. The transfer is removed again if the record fails.
export const shareExistingExpense = async ({ tx, partnerShare, partnerId, partnerName }) => {
  const { data: { user } } = await supabase.auth.getUser()
  const share = await addTransaction({
    type: 'transfer',
    amount: partnerShare,
    date: tx.date,
    description: `Parte de ${partnerName || 'tu pareja'}: ${tx.description}`,
    notes: 'Gasto compartido',
    linked_expense_id: tx.id,
    is_salary: false,
  })
  const { error } = await supabase.from('shared_expenses').insert({
    payer_id: user.id,
    debtor_id: partnerId,
    expense_tx_id: tx.id,
    share_tx_id: share.id,
    description: tx.description,
    date: tx.date,
    total: tx.amount,
    debtor_share: partnerShare,
  })
  if (error) {
    await supabase.from('transactions').delete().eq('id', share.id)
    throw error
  }
  markDirty('transactions', 'shared')
}

// Deletes a shared expense the caller paid: its partner's-part transfer
// and the expense itself (the shared record goes with it via cascade).
export const deleteSharedExpense = async (shared) => {
  if (shared.share_tx_id) {
    const { error } = await supabase.from('transactions').delete().eq('id', shared.share_tx_id)
    if (error) throw error
  }
  const { error } = await supabase.from('transactions').delete().eq('id', shared.expense_tx_id)
  if (error) throw error
  markDirty('transactions', 'shared')
}

export const settleSharedBalance = async () => {
  const { data, error } = await supabase.rpc('settle_shared_balance')
  if (error) throw error
  markDirty('shared')
  return data
}

export const subscribeToShared = (userId, onEvent) => {
  const channel = supabase.channel(`shared_${userId}`)
  ;['payer_id', 'debtor_id'].forEach(col => {
    channel.on('postgres_changes', { event: '*', schema: 'public', table: 'shared_expenses', filter: `${col}=eq.${userId}` }, onEvent)
  })
  ;['from_id', 'to_id'].forEach(col => {
    channel.on('postgres_changes', { event: '*', schema: 'public', table: 'shared_settlements', filter: `${col}=eq.${userId}` }, onEvent)
  })
  channel.subscribe()
  return () => supabase.removeChannel(channel)
}

// ── SAVING GOALS ──────────────────────────────────────────────
export const getSavingGoals = async () => {
  const { data, error } = await supabase
    .from('saving_goals')
    .select('*')
    .order('created_at')
  if (error) throw error
  return data || []
}

export const upsertSavingGoal = async (goal) => {
  const { data: { user } } = await supabase.auth.getUser()
  const profile = await getProfile(user.id)
  const { data, error } = await supabase
    .from('saving_goals')
    .upsert({ ...goal, household_id: profile.household_id })
    .select()
    .single()
  if (error) throw error
  markDirty('savingGoals')
  return data
}

export const deleteSavingGoal = async (id) => {
  const { error } = await supabase.from('saving_goals').delete().eq('id', id)
  if (error) throw error
  markDirty('savingGoals')
}

// ── REALTIME SUBSCRIPTION ─────────────────────────────────────
export const subscribeToHousehold = (householdId, onEvent) => {
  const channel = supabase
    .channel(`household_${householdId}`)
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'transactions',
      filter: `household_id=eq.${householdId}`
    }, onEvent)
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'categories',
      filter: `household_id=eq.${householdId}`
    }, onEvent)
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'fixed_expenses',
      filter: `household_id=eq.${householdId}`
    }, onEvent)
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'house_goals',
      filter: `household_id=eq.${householdId}`
    }, onEvent)
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'saving_goals',
      filter: `household_id=eq.${householdId}`
    }, onEvent)
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'category_pct_history',
      filter: `household_id=eq.${householdId}`
    }, onEvent)
    .subscribe()

  return () => supabase.removeChannel(channel)
}

// ── IPHONE SHORTCUTS ──────────────────────────────────────────
// The personal token iOS Shortcuts send to /api/shortcut. It's made
// here in the browser and only its SHA-256 goes to the database, so
// the token itself is shown once and never stored anywhere readable.
const toHex = (buf) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')

export const getShortcutToken = async () => {
  const { data, error } = await supabase.from('shortcut_tokens').select('token_hint, created_at, last_used_at').maybeSingle()
  if (error) throw error
  return data
}

// Creates the token, or replaces the existing one (the old one stops
// working at once). Returns the token in clear, for showing once.
export const createShortcutToken = async () => {
  const { data: { user } } = await supabase.auth.getUser()
  const token = 'mp_' + toHex(crypto.getRandomValues(new Uint8Array(24)))
  const tokenHash = toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))
  const { error } = await supabase.from('shortcut_tokens').upsert({
    user_id: user.id, token_hash: tokenHash, token_hint: token.slice(-4),
    created_at: new Date().toISOString(), last_used_at: null,
  })
  if (error) throw error
  return token
}

export const revokeShortcutToken = async () => {
  const { data: { user } } = await supabase.auth.getUser()
  const { error } = await supabase.from('shortcut_tokens').delete().eq('user_id', user.id)
  if (error) throw error
}

// Shop → category rules the shortcuts learnt (see src/lib/shortcuts.js).
export const getMerchantRules = async () => {
  const { data, error } = await supabase.from('merchant_rules').select('*').order('merchant_label')
  if (error) throw error
  return data
}

export const saveMerchantRule = async ({ merchantKey, merchantLabel, categoryId }) => {
  const { data: { user } } = await supabase.auth.getUser()
  const profile = await getProfile(user.id)
  const { error } = await supabase.from('merchant_rules').upsert({
    household_id: profile.household_id, merchant_key: merchantKey, merchant_label: merchantLabel,
    category_id: categoryId, updated_at: new Date().toISOString(),
  })
  if (error) throw error
}

export const deleteMerchantRule = async (merchantKey) => {
  const { error } = await supabase.from('merchant_rules').delete().eq('merchant_key', merchantKey)
  if (error) throw error
}
