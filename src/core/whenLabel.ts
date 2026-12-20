/** "Today 14:05" / "Yesterday 09:30" / "3 Dec 22:10". */
export function whenLabel(iso: string, now: Date = new Date()): string {
  const date = new Date(iso)
  const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
  const dayStart = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime()
  const days = Math.round((dayStart(now) - dayStart(date)) / 86_400_000)
  if (days === 0) return `Today ${time}`
  if (days === 1) return `Yesterday ${time}`
  return `${date.getDate()} ${date.toLocaleString('en-US', { month: 'short' })} ${time}`
}
