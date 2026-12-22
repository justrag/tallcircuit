import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { useState, type ComponentType } from 'react'

const routerFor = (Story: ComponentType) => {
  const show = () => <Story />
  return createRouter({ routeTree: createRootRoute({ component: show, notFoundComponent: show }), history: createMemoryHistory() })
}

const WithRouter = ({ story }: { readonly story: ComponentType }) => {
  const [router] = useState(() => routerFor(story))
  // The type of this router differs from the app's own, which the library expects everywhere.
  return <RouterProvider router={router as never} />
}

/** Lets components with links work in stories. The links go nowhere. */
export const RouterDecorator = (Story: ComponentType) => <WithRouter story={Story} />
