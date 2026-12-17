"use client";

import { useState, useTransition, type FormEvent } from "react";
import { saveExpenseCategoryAction, voidExpenseAction } from "@/actions/expenses";
import { ActionNotice } from "@/components/forms/action-notice";
import { ExpenseForm } from "@/components/forms/expense-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, TextInput, TextareaInput } from "@/components/ui/fields";
import { Modal } from "@/components/ui/modal";
import type { ExpenseRecord, LookupOption, ProductCategoryRecord } from "@/lib/domain";
import { formatCurrency } from "@/lib/utils";

export function EditExpenseModal({
  expense,
  categories,
  onClose,
  onUpdated,
}: {
  expense: ExpenseRecord;
  categories: LookupOption[];
  onClose: () => void;
  onUpdated: (expense: ExpenseRecord) => void;
}) {
  // Si la categoría del gasto se desactivó después, se sigue mostrando para no perderla al editar.
  const options: LookupOption[] =
    expense.categoryId && !categories.some((category) => category.id === expense.categoryId)
      ? [{ id: expense.categoryId, name: `${expense.categoryName ?? "Categoría"} (inactiva)` }, ...categories]
      : categories;

  return (
    <Modal
      open
      onClose={onClose}
      title="Editar gasto"
      description="Los cambios se reflejan en el tablero y los reportes."
    >
      <ExpenseForm
        categories={options}
        expense={expense}
        onSuccess={(updated) => {
          onUpdated(updated);
          onClose();
        }}
      />
    </Modal>
  );
}

export function VoidExpenseModal({
  expense,
  onClose,
  onVoided,
}: {
  expense: ExpenseRecord;
  onClose: () => void;
  onVoided: (expense: ExpenseRecord) => void;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await voidExpenseAction({ id: expense.id, reason });

      if (result.success && result.data) {
        onVoided(result.data);
        onClose();
        return;
      }

      setError(result.error ?? result.message);
    });
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Anular gasto"
      description="Deja de contar en el tablero y los reportes, y queda en la lista como anulado."
    >
      <form className="space-y-4" onSubmit={submit}>
        <p className="rounded-[var(--radius-control)] bg-[var(--surface-2)] px-3.5 py-3 text-[15px] text-[var(--ink-2)]">
          {expense.concept}: <strong>{formatCurrency(expense.amount)}</strong>
        </p>
        <Field label="Motivo">
          <TextareaInput
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            placeholder="Error de carga o gasto duplicado"
          />
        </Field>
        {error ? <ActionNotice tone="error" message={error} /> : null}
        <div className="sheet-actions flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="danger" busy={pending}>
            Anular gasto
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** Las compras cargan su gasto en "Insumos": la base no deja renombrarla ni desactivarla. */
function isPurchaseCategory(category: ProductCategoryRecord) {
  return category.name.toLowerCase() === "insumos";
}

export function ExpenseCategoriesModal({
  categories,
  onClose,
}: {
  categories: ProductCategoryRecord[];
  onClose: () => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save(input: { id?: string; name: string; isActive: boolean }, onSaved?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await saveExpenseCategoryAction(input);

      if (result.success) {
        onSaved?.();
        return;
      }

      setError(result.error ?? result.message);
    });
  }

  function startEditing(category: ProductCategoryRecord | null) {
    setError(null);
    setEditingId(category?.id ?? null);
    setName(category?.name ?? "");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const current = categories.find((category) => category.id === editingId);
    save({ id: current?.id, name, isActive: current?.isActive ?? true }, () => startEditing(null));
  }

  return (
    <Modal open onClose={onClose} title="Categorías de gasto" description="Creá, renombrá o desactivá categorías.">
      <div className="space-y-4">
        {error ? <ActionNotice tone="error" message={error} /> : null}

        <ul className="divide-y divide-[var(--line)] rounded-[14px] border border-[var(--line)]">
          {categories.map((category) => (
            <li key={category.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <p className="text-[15px] font-semibold">{category.name}</p>
              <div className="flex items-center gap-2">
                {category.isActive ? <Badge tone="success">Activa</Badge> : <Badge>Inactiva</Badge>}
                {isPurchaseCategory(category) ? (
                  <span className="text-[13px] text-[var(--muted)]">La usan las compras</span>
                ) : (
                  <>
                    <Button type="button" variant="secondary" disabled={pending} onClick={() => startEditing(category)}>
                      Editar
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={pending}
                      onClick={() => save({ id: category.id, name: category.name, isActive: !category.isActive })}
                    >
                      {category.isActive ? "Desactivar" : "Activar"}
                    </Button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>

        <form className="space-y-2" onSubmit={submit}>
          <Field label={editingId ? "Nombre de la categoría" : "Nueva categoría"}>
            <TextInput value={name} onChange={(event) => setName(event.target.value)} placeholder="Impuestos" />
          </Field>
          <div className="flex justify-end gap-2">
            {editingId ? (
              <Button type="button" variant="ghost" onClick={() => startEditing(null)} disabled={pending}>
                Cancelar
              </Button>
            ) : null}
            <Button type="submit" busy={pending}>
              {editingId ? "Guardar nombre" : "Crear categoría"}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
