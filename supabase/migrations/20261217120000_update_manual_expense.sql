-- Gastos: editar un gasto cargado a mano (concepto, fecha, categoria, monto y notas).
-- Solo administrador. No se editan los gastos que vienen de una compra ni los anulados.

create or replace function public.update_manual_expense(payload jsonb)
returns public.expenses
language plpgsql
security definer
set search_path = public
as $$
declare
  v_expense public.expenses;
  v_user_id uuid := public.require_admin();
  v_category_id uuid := (payload ->> 'categoryId')::uuid;
  v_amount numeric(14, 2) := (payload ->> 'amount')::numeric;
  v_concept text := nullif(trim(payload ->> 'concept'), '');
begin
  select * into v_expense
  from public.expenses
  where id = (payload ->> 'id')::uuid
  for update;

  if v_expense.id is null then
    raise exception 'Gasto inexistente';
  end if;

  if v_expense.source <> 'manual' or v_expense.linked_purchase_id is not null then
    raise exception 'Este gasto viene de una compra: no se edita a mano';
  end if;

  if v_expense.voided_at is not null then
    raise exception 'Un gasto anulado no se puede editar';
  end if;

  if v_concept is null or length(v_concept) < 2 then
    raise exception 'El concepto del gasto es obligatorio';
  end if;

  if v_amount is null or v_amount <= 0 then
    raise exception 'El monto debe ser mayor a cero';
  end if;

  -- Si la categoria no cambia se acepta aunque se haya desactivado despues de cargar el gasto.
  if v_category_id is distinct from v_expense.category_id and not exists (
    select 1 from public.expense_categories where id = v_category_id and is_active
  ) then
    raise exception 'Categoria de gasto inexistente o inactiva';
  end if;

  update public.expenses
  set
    expense_date = coalesce(nullif(payload ->> 'expenseDate', '')::date, expense_date),
    concept = v_concept,
    category_id = v_category_id,
    amount = v_amount,
    notes = nullif(trim(payload ->> 'notes'), '')
  where id = v_expense.id
  returning * into v_expense;

  return v_expense;
end;
$$;

revoke execute on function public.update_manual_expense(jsonb) from public, anon;
grant execute on function public.update_manual_expense(jsonb) to authenticated;
