import type { RunElk } from './layout'

type Elk = { readonly layout: RunElk }

const startElk = async (): Promise<Elk> => {
  const [{ default: ELK }, { default: ElkWorker }] = await Promise.all([
    import('elkjs/lib/elk-api.js'),
    import('elkjs/lib/elk-worker.min.js?worker'),
  ])
  const elk = new ELK({ workerFactory: () => new ElkWorker() })
  return { layout: (graph) => elk.layout(graph) }
}

const lazily = <T,>(create: () => Promise<T>): (() => Promise<T>) => {
  let value: Promise<T> | undefined
  return () => (value ??= create())
}

const getElk = lazily(startElk)

/** Runs elkjs in a web worker, which is only downloaded and started on first use. Browser only. */
export const runElkInWorker: RunElk = async (graph) => (await getElk()).layout(graph)
