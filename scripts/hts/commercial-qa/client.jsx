import { createRoot, hydrateRoot } from 'react-dom/client'
import { view } from './view'

const container = document.getElementById('qa-catalog')
const page = container.dataset.page
const tree = await view(page, location.search)
if (location.search) {
  // Static pages contain the unfiltered projection. The URL wins on deep links.
  createRoot(container).render(tree)
} else {
  hydrateRoot(container, tree)
}
if (page.startsWith('HT-') && location.hash === '#cotizar') {
  requestAnimationFrame(() => document.getElementById('cotizar')?.scrollIntoView())
}
