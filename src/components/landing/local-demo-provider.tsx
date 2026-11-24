'use client'

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { canRunLocalDemo } from '@/lib/demo/capability'
import {
  DemoFailure,
  LocalDemoSession,
  type DemoState,
} from '@/lib/demo/session'
import type { DemoRequest, DemoResult } from '@/lib/demo/protocol'

type Kind = DemoRequest['kind']
type Run = {
  request: DemoRequest
  result?: DemoResult
  error?: DemoFailure['reason']
}
type DemoContext = {
  state: DemoState
  runs: Partial<Record<Kind, Run>>
  run: (request: DemoRequest) => void
  stop: () => void
  clear: (kind: Kind) => void
}
const LocalDemoContext = createContext<DemoContext | null>(null)

/** A null context keeps the static page fully usable before and without WebGPU. */
export function useLocalDemos() {
  return useContext(LocalDemoContext)
}

/** Shares one on-demand model and keeps results with the example that requested them. */
export function LocalDemoProvider({ children }: { children: ReactNode }) {
  const [eligible, setEligible] = useState(false)
  const [state, setState] = useState<DemoState>({ phase: 'cold' })
  const [session] = useState(() => new LocalDemoSession(setState))
  const [runs, setRuns] = useState<DemoContext['runs']>({})

  useEffect(() => {
    let mounted = true
    void canRunLocalDemo().then((allowed) => {
      if (mounted) setEligible(allowed)
    })
    const close = () => session.close()
    window.addEventListener('pagehide', close)
    return () => {
      mounted = false
      window.removeEventListener('pagehide', close)
      close()
    }
  }, [session])

  /** Retires old results immediately; a late reply cannot replace a newer action. */
  function run(request: DemoRequest) {
    if (!eligible || session.busy) return
    const kind = request.kind
    setRuns((old) => ({ ...old, [kind]: { request } }))
    const finish = (outcome: Pick<Run, 'result' | 'error'>) => {
      setRuns((old) =>
        old[kind]?.request === request
          ? { ...old, [kind]: { request, ...outcome } }
          : old
      )
    }
    void session.run(request).then(
      (result) => finish({ result }),
      (error: unknown) =>
        finish({ error: error instanceof DemoFailure ? error.reason : 'run' })
    )
  }

  return (
    <LocalDemoContext.Provider
      value={
        eligible
          ? {
              state,
              runs,
              run,
              stop: () => session.close(),
              clear: (kind) =>
                setRuns((old) => ({ ...old, [kind]: undefined })),
            }
          : null
      }
    >
      {children}
    </LocalDemoContext.Provider>
  )
}
