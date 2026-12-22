import { createContext, useContext } from 'react'
import type { ComponentId, PartKind } from '#/domain/circuit'

/** What a part on the canvas can ask for. Null while the circuit cannot be edited. */
export type CanvasActions = { readonly setValue: (id: ComponentId, value: PartKind) => void } | null

export const CanvasActionsContext = createContext<CanvasActions>(null)
export const useCanvasActions = () => useContext(CanvasActionsContext)
