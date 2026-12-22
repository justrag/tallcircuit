export type ComponentId = string
export type NetId = string
export type TerminalName = 'a' | 'b'

export type PartKind =
  | { readonly kind: 'battery'; readonly volts: number }
  | { readonly kind: 'resistor'; readonly ohms: number }
  | { readonly kind: 'lamp'; readonly ratedVolts: number; readonly ratedWatts: number }
  | { readonly kind: 'switch'; readonly closed: boolean }

export type Component = {
  readonly id: ComponentId
  readonly name: string
  /** For a battery, `a` is the positive terminal. */
  readonly terminals: Readonly<Record<TerminalName, NetId>>
  readonly assumed?: boolean
} & PartKind

export type Net = { readonly id: NetId; readonly name?: string }

export type Circuit = {
  readonly schemaVersion: 1
  readonly components: readonly Component[]
  readonly nets: readonly Net[]
}

export type Terminal = { readonly componentId: ComponentId; readonly terminal: TerminalName }

/** Every component terminal joined to the given net. */
export const terminalsOnNet = (circuit: Circuit, netId: NetId): readonly Terminal[] =>
  circuit.components.flatMap((component) =>
    (['a', 'b'] as const)
      .filter((terminal) => component.terminals[terminal] === netId)
      .map((terminal) => ({ componentId: component.id, terminal })),
  )

/** Builds a circuit from its components, creating one net per distinct terminal value. */
export const circuitFrom = (components: readonly Component[]): Circuit => ({
  schemaVersion: 1,
  components,
  nets: [...new Set(components.flatMap(({ terminals }) => [terminals.a, terminals.b]))].map(
    (id) => ({ id }),
  ),
})
