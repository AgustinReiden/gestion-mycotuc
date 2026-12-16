-- Gastos: anular un gasto cargado a mano (con motivo) y administrar las categorias de gasto.
-- Solo administrador. Los gastos de compras se siguen anulando al anular la compra.

create unique index if not exists expense_categories_name_lower_key
  on public.expense_categories (lower(name));

create or replace function public.void_manual_expense(payload jsonb)
returns public.expenses
language plpgsql
security definer
set search_path = public
as $$
declare
  v_expense public.expenses;
  v_user_id uuid := public.require_admin();
  v_reason text := nullif(trim(payload ->> 'reason'), '');
begin
  if v_reason is null or length(v_reason) < 3 then
    raise exception 'El motivo de la anulacion es obligatorio';
  end if;

  select * into v_expense
  from public.expenses
  where id = (payload ->> 'id')::uuid
  for update;

  if v_expense.id is null then
    raise exception 'Gasto inexistente';
  end if;

  if v_expense.source <> 'manual' or v_expense.linked_purchase_id is not null then
    raise exception 'Este gasto viene de una compra: se anula anulando la compra';
  end if;

  if v_expense.voided_at is not null then
    raise exception 'El gasto ya esta anulado';
  end if;

  update public.expenses
  set voided_at = timezone('utc', now()), voided_by = v_user_id, void_reason = v_reason
  where id = v_expense.id
  returning * into v_expense;

  return v_expense;
end;
$$;

create or replace function public.save_expense_category(payload jsonb)
returns public.expense_categories
language plpgsql
security definer
set search_path = public
as $$
declare
  v_category public.expense_categories;
  v_id uuid := nullif(payload ->> 'id', '')::uuid;
  v_name text := nullif(trim(payload ->> 'name'), '');
  v_old_name text;
  v_old_active boolean;
  v_active boolean;
begin
  perform public.require_admin();

  if v_name is null or length(v_name) < 2 then
    raise exception 'El nombre de la categoria es obligatorio';
  end if;

  if exists (
    select 1 from public.expense_categories
    where lower(name) = lower(v_name) and id is distinct from v_id
  ) then
    raise exception 'Ya existe una categoria con ese nombre';
  end if;

  if v_id is null then
    insert into public.expense_categories (name, is_active)
    values (v_name, coalesce((payload ->> 'isActive')::boolean, true))
    returning * into v_category;

    return v_category;
  end if;

  select name, is_active into v_old_name, v_old_active
  from public.expense_categories
  where id = v_id
  for update;

  if v_old_name is null then
    raise exception 'Categoria inexistente';
  end if;

  v_active := coalesce((payload ->> 'isActive')::boolean, v_old_active);

  -- register_supply_purchase_core busca "Insumos" por nombre y activa.
  if lower(v_old_name) = 'insumos' and (lower(v_name) <> 'insumos' or not v_active) then
    raise exception 'La categoria Insumos la usan las compras: no se puede renombrar ni desactivar';
  end if;

  update public.expense_categories
  set name = v_name, is_active = v_active
  where id = v_id
  returning * into v_category;

  return v_category;
end;
$$;

revoke execute on function public.void_manual_expense(jsonb) from public, anon;
revoke execute on function public.save_expense_category(jsonb) from public, anon;
grant execute on function public.void_manual_expense(jsonb) to authenticated;
grant execute on function public.save_expense_category(jsonb) to authenticated;
