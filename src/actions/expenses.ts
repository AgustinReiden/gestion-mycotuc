"use server";

import { CACHE_TAGS } from "@/lib/cache";
import type { ActionResponse, ExpenseRecord, ProductCategoryRecord } from "@/lib/domain";
import { mapProductCategory } from "@/lib/mappers";
import { expenseFormSchema, expenseUpdateSchema, productCategoryFormSchema, reversalSchema } from "@/lib/validators";
import { getExpenseRecord } from "./records";
import { failure, getAuthenticatedClient, getReturnedId, refreshTags, revalidatePaths, success } from "./shared";

export async function createExpenseAction(input: unknown): Promise<ActionResponse<ExpenseRecord>> {
  const parsed = expenseFormSchema.safeParse(input);

  if (!parsed.success) {
    return failure("No pudimos registrar el gasto.", parsed.error);
  }

  try {
    const { supabase } = await getAuthenticatedClient();
    const { data, error } = await supabase.rpc("create_manual_expense", {
      payload: {
        concept: parsed.data.concept,
        expenseDate: parsed.data.expenseDate,
        categoryId: parsed.data.categoryId,
        amount: parsed.data.amount,
        notes: parsed.data.notes,
      },
    });

    if (error) throw error;

    const expenseId = getReturnedId(data);

    if (!expenseId) {
      throw new Error("No pudimos recuperar el gasto registrado.");
    }

    const expense = await getExpenseRecord(supabase, expenseId);

    if (!expense) {
      throw new Error("No pudimos recuperar el gasto actualizado.");
    }

    refreshTags(CACHE_TAGS.expenses);
    revalidatePaths("/gastos", "/dashboard", "/reportes");
    return success("Gasto registrado.", expense);
  } catch (error) {
    return failure("No pudimos registrar el gasto.", error);
  }
}

export async function updateExpenseAction(input: unknown): Promise<ActionResponse<ExpenseRecord>> {
  const parsed = expenseUpdateSchema.safeParse(input);

  if (!parsed.success) {
    return failure("No pudimos guardar los cambios del gasto.", parsed.error);
  }

  try {
    const { supabase } = await getAuthenticatedClient();
    const { error } = await supabase.rpc("update_manual_expense", {
      payload: {
        id: parsed.data.id,
        concept: parsed.data.concept,
        expenseDate: parsed.data.expenseDate,
        categoryId: parsed.data.categoryId,
        amount: parsed.data.amount,
        notes: parsed.data.notes,
      },
    });

    if (error) throw error;

    const expense = await getExpenseRecord(supabase, parsed.data.id);

    if (!expense) {
      throw new Error("No pudimos recuperar el gasto actualizado.");
    }

    refreshTags(CACHE_TAGS.expenses);
    revalidatePaths("/gastos", "/dashboard", "/reportes");
    return success("Gasto actualizado.", expense);
  } catch (error) {
    return failure("No pudimos guardar los cambios del gasto.", error);
  }
}

export async function voidExpenseAction(input: unknown): Promise<ActionResponse<ExpenseRecord>> {
  const parsed = reversalSchema.safeParse(input);

  if (!parsed.success) {
    return failure("No pudimos anular el gasto.", parsed.error.issues[0]?.message ?? parsed.error);
  }

  try {
    const { supabase } = await getAuthenticatedClient();
    const { error } = await supabase.rpc("void_manual_expense", { payload: parsed.data });

    if (error) throw error;

    const expense = await getExpenseRecord(supabase, parsed.data.id);

    if (!expense) {
      throw new Error("No pudimos recuperar el gasto anulado.");
    }

    refreshTags(CACHE_TAGS.expenses);
    revalidatePaths("/gastos", "/dashboard", "/reportes");
    return success("Gasto anulado.", expense);
  } catch (error) {
    return failure("No pudimos anular el gasto.", error);
  }
}

export async function saveExpenseCategoryAction(input: unknown): Promise<ActionResponse<ProductCategoryRecord>> {
  const parsed = productCategoryFormSchema.safeParse(input);

  if (!parsed.success) {
    return failure("No pudimos guardar la categoría.", parsed.error.issues[0]?.message ?? parsed.error);
  }

  try {
    const { supabase } = await getAuthenticatedClient();
    const { data, error } = await supabase.rpc("save_expense_category", { payload: parsed.data });

    if (error) throw error;

    refreshTags(CACHE_TAGS.lookups, CACHE_TAGS.expenses);
    revalidatePaths("/gastos", "/dashboard", "/reportes");
    return success("Categoría guardada.", mapProductCategory(data));
  } catch (error) {
    return failure("No pudimos guardar la categoría.", error);
  }
}
