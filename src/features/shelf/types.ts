import type { z } from 'zod'
import type { formatSchema, kindSchema, newShelfItemSchema, shelfItemSchema, statusSchema, updateShelfItemSchema } from './schema'

export type ShelfKind = z.infer<typeof kindSchema>
export type ShelfFormat = z.infer<typeof formatSchema>
export type ShelfStatus = z.infer<typeof statusSchema>
export type ShelfItem = z.infer<typeof shelfItemSchema>
export type NewShelfItem = z.input<typeof newShelfItemSchema>
export type ShelfItemChanges = z.input<typeof updateShelfItemSchema>

export interface ShelfImportResult {
  shelfAdded: number
}
