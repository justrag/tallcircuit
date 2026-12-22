import { createContext, useContext } from 'react'
import { useStore } from 'zustand'
import type { EditorActions, EditorState, EditorStore } from './store'

export const EditorContext = createContext<EditorStore | null>(null)

const useEditorStore = (): EditorStore => {
  const store = useContext(EditorContext)
  if (!store) throw new Error('This component must be inside an EditorContext')
  return store
}

export const useEditor = <Value,>(select: (state: EditorState) => Value): Value => useStore(useEditorStore(), select)
export const useEditorActions = (): EditorActions => useStore(useEditorStore(), (state) => state.actions)
