import type { StorybookConfig } from '@storybook/react-vite'

export default {
  stories: ['../src/**/*.stories.tsx'],
  addons: ['@storybook/addon-a11y', '@storybook/addon-vitest'],
  // Strict mode restarts every component once, as the app does in development, which exposes effects that cannot be repeated.
  // Its own Vite config, because the app's one includes the TanStack Start server.
  framework: { name: '@storybook/react-vite', options: { strictMode: true, builder: { viteConfigPath: '.storybook/vite.config.ts' } } },
  core: { disableTelemetry: true },
} satisfies StorybookConfig
