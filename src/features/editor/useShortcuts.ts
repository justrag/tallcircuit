import { useEffect } from 'react'
import type { EditorActions } from './store'

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

const actionFor = (event: KeyboardEvent, actions: EditorActions): (() => void) | undefined => {
  const key = event.key.toLowerCase()
  if (event.ctrlKey || event.metaKey) {
    if (key === 'enter') return actions.solve
    if (key === 'z') return event.shiftKey ? actions.redo : actions.undo
    if (key === 'y') return actions.redo
    return undefined
  }
  if (event.altKey) return undefined
  if (key === 'delete' || key === 'backspace') return actions.deleteSelection
  if (key === 'r') return actions.rotateSelection
  return undefined
}

/** Keyboard shortcuts for the whole editor. Text boxes keep their own keys. */
export const useShortcuts = (actions: EditorActions, enabled: boolean) => {
  useEffect(() => {
    if (!enabled) return undefined
    const handle = (event: KeyboardEvent) => {
      if (isTyping(event.target)) return
      const action = actionFor(event, actions)
      if (!action) return
      event.preventDefault()
      action()
    }
    window.addEventListener('keydown', handle)
    return () => { window.removeEventListener('keydown', handle) }
  }, [actions, enabled])
}
