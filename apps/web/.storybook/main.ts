import { defineMain } from "@storybook/react-vite/node";

export default defineMain({
  addons: [
    "@storybook/addon-a11y",
    "@chromatic-com/storybook",
    "@storybook/addon-vitest",
    "@storybook/addon-docs",
    "@storybook-community/storybook-dark-mode",
    "storybook-addon-tag-badges"
  ],
  features: {
    experimentalTestSyntax: true
  },
  framework: "@storybook/react-vite",
  staticDirs: ["../public"],
  stories: ["../src/**/*.mdx", "../src/**/*.stories.@(ts|tsx)"],
  tags: {
    "test-only": {
      hideFromAutodocs: true,
      hideFromSidebar: false
    }
  },
  /** The app forbids being framed, and Storybook shows every story in an iframe. */
  viteFinal(config) {
    return { ...config, server: { ...config.server, headers: {} } };
  }
});
