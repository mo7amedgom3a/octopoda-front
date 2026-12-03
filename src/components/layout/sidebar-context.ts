import { createContext, useContext } from 'react'

export const CollapsedContext = createContext(false)

/** Whether the sidebar is collapsed to its 48px icon rail. */
export const useSidebarCollapsed = () => useContext(CollapsedContext)
