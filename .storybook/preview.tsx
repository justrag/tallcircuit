import '../src/styles.css'
import type { Preview } from '@storybook/react-vite'

export default {
  parameters: {
    // Accessibility problems fail the test run.
    a11y: { test: 'error' },
    backgrounds: { disable: true },
    controls: { expanded: true },
  },
  globalTypes: {
    theme: {
      description: 'Theme',
      toolbar: { icon: 'contrast', items: [{ value: 'light', title: 'Notebook' }, { value: 'dark', title: 'Chalkboard' }], dynamicTitle: true },
    },
  },
  initialGlobals: { theme: 'light' },
  decorators: [
    (Story, { globals }) => {
      document.documentElement.style.colorScheme = globals['theme'] === 'dark' ? 'dark' : 'light'
      return <Story />
    },
  ],
} satisfies Preview
