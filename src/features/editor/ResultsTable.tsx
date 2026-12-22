import {
  createColumnHelper, createSortedRowModel, rowSortingFeature, sortFn_alphanumeric, tableFeatures, useTable,
} from '@tanstack/react-table'
import { useMemo } from 'react'
import type { Component, ComponentId, PartKind } from '#/domain/circuit'
import { describeValue, formatQuantity } from '#/domain/format'
import { parseValue, TYPING_EXAMPLES } from '#/domain/parse'
import { resistanceOf } from '#/domain/resistance'
import { fail, succeed, type Result } from '#/domain/result'
import type { PartResult } from '#/domain/solve'
import { isValidName, LIMITS } from '#/domain/validate'
import { TextField } from '../canvas/TextField'

type Row = { readonly component: Component; readonly result: PartResult | undefined }

export type TableActions = {
  readonly setValue: (id: ComponentId, value: PartKind) => void
  readonly rename: (id: ComponentId, name: string) => void
  readonly toggleSwitch: (id: ComponentId) => void
}

type Props = {
  readonly components: readonly Component[]
  readonly results: ReadonlyMap<ComponentId, PartResult> | undefined
  readonly selected: readonly ComponentId[]
  readonly editable: boolean
  /** Switches work even where nothing else can be edited, except while the circuit must not change. */
  readonly isLocked?: boolean
  readonly onSelect: (id: ComponentId) => void
  readonly actions: TableActions
}

const features = tableFeatures({ rowSortingFeature, sortedRowModel: createSortedRowModel() })
const helper = createColumnHelper<typeof features, Row>()

/** Parts sort by the size of their main value, so 1 kΩ comes after 220 Ω. */
const sizeOf = (part: PartKind): number =>
  part.kind === 'battery' ? part.volts : part.kind === 'switch' ? Number(part.closed) : (resistanceOf(part) ?? 0)

const columns = helper.columns([
  helper.accessor(({ component }) => component.name, { id: 'part', header: 'Part', sortFn: sortFn_alphanumeric }),
  helper.accessor(({ component }) => sizeOf(component), { id: 'value', header: 'Value' }),
  helper.accessor(({ result }) => Math.abs(result?.volts ?? 0), { id: 'volts', header: 'Voltage' }),
  helper.accessor(({ result }) => Math.abs(result?.amps ?? 0), { id: 'amps', header: 'Current' }),
  helper.accessor(({ result }) => Math.abs(result?.watts ?? 0), { id: 'watts', header: 'Power' }),
])

const parseName = (components: readonly Component[], id: ComponentId, text: string): Result<string, string> => {
  const name = text.trim()
  if (!isValidName(name)) return fail(`Enter a name of 1 to ${LIMITS.nameLength} characters.`)
  if (components.some((other) => other.id !== id && other.name === name)) return fail(`Another part is already called ${name}.`)
  return succeed(name)
}

const Value = ({ component, editable, isLocked, actions }: { component: Component; editable: boolean; isLocked: boolean; actions: TableActions }) => {
  const text = describeValue(component)
  if (component.kind === 'switch')
    return (
      <button
        type="button" role="switch" className="switch-button" aria-checked={component.closed} disabled={isLocked}
        aria-label={`${component.name} closed`} onClick={() => { actions.toggleSwitch(component.id) }}
      >
        {text}
      </button>
    )
  return (
    <>
      {editable ? (
        <TextField
          label={`Value of ${component.name}`} text={text} hint={`Type ${TYPING_EXAMPLES[component.kind]}`}
          parse={(input) => parseValue(component.kind, input)}
          onChange={(value) => { actions.setValue(component.id, value) }}
        />
      ) : text}
      {component.kind === 'lamp' && <small>{formatQuantity(resistanceOf(component) ?? 0, 'Ω')}</small>}
      {component.assumed && <small>assumed</small>}
    </>
  )
}

const Amount = ({ value, unit }: { value: number | undefined; unit: string }) =>
  value === undefined ? <span title="Undefined, because the two sides are not connected">undefined</span> : formatQuantity(Math.abs(value), unit)

const ARIA_SORT = { asc: 'ascending', desc: 'descending', false: 'none' } as const

export const ResultsTable = ({ components, results, selected, editable, isLocked = false, onSelect, actions }: Props) => {
  const data = useMemo(() => components.map((component): Row => ({ component, result: results?.get(component.id) })), [components, results])
  const table = useTable({ features, columns, data, getRowId: ({ component }) => component.id })

  return (
    <table className="results">
      <caption className="visually-hidden">Parts and results</caption>
      <thead>
        {table.getHeaderGroups().map((group) => (
          <tr key={group.id}>
            {group.headers.map((header) => {
              const sorted = header.column.getIsSorted()
              return (
                <th key={header.id} scope="col" aria-sort={ARIA_SORT[sorted === false ? 'false' : sorted]}>
                  <button type="button" onClick={header.column.getToggleSortingHandler()} data-sorted={sorted}>
                    <table.FlexRender header={header} />
                  </button>
                </th>
              )
            })}
          </tr>
        ))}
      </thead>
      <tbody>
        {table.getRowModel().rows.map(({ id, original: { component, result } }) => (
          <tr
            key={id} data-selected={selected.includes(id)}
            onClick={() => { onSelect(id) }}
            onFocus={() => { onSelect(id) }}
          >
            <th scope="row">
              {editable ? (
                <TextField
                  label={`Name of ${component.name}`} text={component.name}
                  parse={(input) => parseName(components, id, input)}
                  onChange={(name) => { actions.rename(id, name) }}
                />
              ) : component.name}
            </th>
            <td><Value isLocked={isLocked} component={component} editable={editable} actions={actions} /></td>
            <td>{result && <Amount value={result.volts} unit="V" />}</td>
            <td>{result && <Amount value={result.amps} unit="A" />}</td>
            <td>
              {result && <Amount value={result.watts} unit="W" />}
              {result && result.watts < 0 && <small>supplied</small>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
