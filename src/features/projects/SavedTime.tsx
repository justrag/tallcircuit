import { useSyncExternalStore } from 'react'

const never = () => () => undefined
const show = (iso: string, timeZone?: string) =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', ...(timeZone === undefined ? {} : { timeZone }) }).format(new Date(iso))

/** A time in the user's own time zone. The server does not know the zone, so it sends UTC and the browser corrects it. */
export const SavedTime = ({ iso }: { readonly iso: string }) => {
  const text = useSyncExternalStore(never, () => show(iso), () => `${show(iso, 'UTC')} UTC`)
  return <time dateTime={iso}>{text}</time>
}
