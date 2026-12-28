import { useEffect, useEffectEvent } from 'react'
import type { EditorActions } from './store'

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

const actionFor = (event: KeyboardEvent, actions: EditorActions, goToConnections: () => void): (() => void) | undefined => {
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
  if (key === 'c') return goToConnections
  return undefined
}

/**
 * Keyboard shortcuts for the whole editor. Text boxes keep their own keys, except Ctrl+S,
 * which would otherwise open the browser's own save window. `save` is undefined if there is nothing to save.
 */
export const useShortcuts = (actions: EditorActions, enabled: boolean, save: (() => void) | undefined, goToConnections: () => void) => {
  // Reads the newest `save`, because applying typed text may be what makes saving possible.
  const saveNow = useEffectEvent(() => { save?.() })
  const goNow = useEffectEvent(goToConnections)
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 's' || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return
      event.preventDefault()
      // Leaving a text box applies what was typed, so it is saved too.
      if (event.target instanceof HTMLElement && isTyping(event.target)) event.target.blur()
      setTimeout(saveNow)
    }
    window.addEventListener('keydown', handle)
    return () => { window.removeEventListener('keydown', handle) }
  }, [])

  useEffect(() => {
    if (!enabled) return undefined
    const handle = (event: KeyboardEvent) => {
      if (isTyping(event.target)) return
      const action = actionFor(event, actions, () => { goNow() })
      if (!action) return
      event.preventDefault()
      action()
    }
    window.addEventListener('keydown', handle)
    return () => { window.removeEventListener('keydown', handle) }
  }, [actions, enabled])
}
