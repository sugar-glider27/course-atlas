import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { buildIndex, type CatalogIndex } from './indexes'
import { loadPublicData, type PublicData } from './load'

export interface DataValue extends PublicData { index: CatalogIndex }

const DataContext = createContext<DataValue | null>(null)

type LoadState = { status: 'loading' } | { status: 'ready'; value: DataValue } | { status: 'error'; message: string }

export function DataProvider({ children, fallback }: { children: ReactNode; fallback: (state: LoadState) => ReactNode }) {
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  useEffect(() => {
    let cancelled = false
    loadPublicData()
      .then((data) => {
        if (!cancelled) setState({ status: 'ready', value: { ...data, index: buildIndex(data.catalog.courses, data.offerings.offerings, data.names.courses) } })
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ status: 'error', message: error instanceof Error ? error.message : String(error) })
      })
    return () => { cancelled = true }
  }, [])
  if (state.status !== 'ready') return <>{fallback(state)}</>
  return <DataContext.Provider value={state.value}>{children}</DataContext.Provider>
}

export function useData(): DataValue {
  const value = useContext(DataContext)
  if (!value) throw new Error('useData must be used inside <DataProvider>')
  return value
}
