"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { deleteNote, isNoteKind, saveNote, toggleFavorite } from "@/lib/annotations";

export interface ActionState {
  ok: boolean;
  error?: string;
}

function str(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
}

export async function saveNoteAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const kind = str(form, "kind");
  const documentId = str(form, "documentId");
  if (!documentId || !isNoteKind(kind)) return { ok: false, error: "Faltan datos de la nota." };
  try {
    saveNote(getDb(), {
      id: str(form, "id") || undefined,
      documentId,
      sectionId: str(form, "sectionId") || null,
      kind,
      body: str(form, "body"),
    });
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo guardar la nota." };
  }
  revalidatePath(`/doc/${documentId}`);
  revalidatePath("/notas");
  return { ok: true };
}

export async function deleteNoteAction(form: FormData): Promise<void> {
  const id = str(form, "id");
  if (!id) return;
  deleteNote(getDb(), id);
  revalidatePath(`/doc/${str(form, "documentId")}`);
  revalidatePath("/notas");
}

export async function toggleFavoriteAction(form: FormData): Promise<void> {
  const documentId = str(form, "documentId");
  if (!documentId) return;
  toggleFavorite(getDb(), documentId, str(form, "sectionId") || null);
  revalidatePath(`/doc/${documentId}`);
  revalidatePath("/favoritos");
}
