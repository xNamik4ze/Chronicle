import { isValidDateKey, type DateKey } from '../../core/dateKey'

/** A routine active period: start date and optional end date. */
export interface Period {
  startOn: DateKey
  /** `null` means open-ended. */
  endOn: DateKey | null
}

/** Validates the three inputs and returns the period, or an English error message. */
export function readPeriod(start: string, end: string, openEnded: boolean): Period | string {
  if (!isValidDateKey(start)) return 'Pick a start date.'
  if (openEnded) return { startOn: start, endOn: null }
  if (!isValidDateKey(end)) return 'Pick an end date, or tick Open-ended.'
  if (end < start) return 'The end date cannot be before the start date.'
  return { startOn: start, endOn: end }
}
