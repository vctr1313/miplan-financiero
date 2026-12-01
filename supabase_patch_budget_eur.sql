-- ── PRESUPUESTOS EN € FIJOS ──────────────────────────────────
-- A budget typed in euros used to be stored only as a % of the salary
-- in Ajustes, and each pot then received that % of the nómina that
-- actually came in. Whenever the two differed by a few euros, "100 €/mes"
-- became 99,79 € (Transporte, nómina of 30 nov). Now a category can
-- carry a fixed amount, budget_eur, which every cycle gets exactly;
-- user_pct stays for categories set as a % of the nómina and for views
-- that show percentages. See catBudget in src/lib/finance.js.
--
-- First run only (the column doesn't exist yet): every category's
-- current budget becomes the fixed € figure the app shows for it today
-- (salary in Ajustes × %), effective from now. Closed cycles keep the
-- allocation they had; the cycle in progress and later ones get the
-- exact euros. Safe to re-run: later runs change nothing.

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'categories' and column_name = 'budget_eur'
  ) then
    alter table categories add column budget_eur numeric(12,2);
    alter table category_pct_history add column if not exists budget_eur numeric(12,2);

    update categories c
    set budget_eur = round(p.salary * c.user_pct / 100, 2)
    from (
      select distinct on (household_id) household_id, salary
      from profiles
      where salary > 0
      order by household_id, salary desc
    ) p
    where p.household_id = c.household_id;

    insert into category_pct_history (household_id, category_id, user_pct, budget_eur, effective_from)
    select c.household_id, c.id, c.user_pct, c.budget_eur, now()
    from categories c
    where c.budget_eur is not null;
  end if;
end $$;

alter table category_pct_history add column if not exists budget_eur numeric(12,2);
