"use server"

import { refresh } from "next/cache"
import { z } from "zod"

import { must, run, type Result } from "@/lib/action-result"
import { requireAction } from "@/lib/session"
import { createClient } from "@/lib/supabase/server"

/**
 * Removes a batch's leads that have no calls logged, within 24 hours of the import.
 * Admin and Sales manager can undo any batch, a Lead gen specialist their own; undo_import
 * checks both. Returns how many leads were removed.
 */
export async function undoImport(batchId: string): Promise<Result<number>> {
  return run(async () => {
    const id = z.string().uuid().parse(batchId)
    await requireAction("import_history")
    const supabase = await createClient()
    const removed = must(await supabase.rpc("undo_import", { p_batch_id: id }))
    refresh()
    return removed
  })
}
