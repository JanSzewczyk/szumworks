import "../src/fonts.ts";
import "../src/styles.css";
import "../src/i18n/i18n.ts";

import addonA11y from "@storybook/addon-a11y";
import addonDocs from "@storybook/addon-docs";
import { DocsContainer, type DocsContainerProps } from "@storybook/addon-docs/blocks";
import { definePreview } from "@storybook/react-vite";
import { DARK_MODE_EVENT_NAME } from "@storybook-community/storybook-dark-mode";
import i18next from "i18next";
import * as React from "react";

import dark from "./theme/dark.ts";
import light from "./theme/light.ts";

function DarkModeDocsContainer(props: DocsContainerProps) {
  const [isDark, setDark] = React.useState(true);

  React.useEffect(() => {
    props.context.channel.on(DARK_MODE_EVENT_NAME, setDark);
    return () => props.context.channel.removeListener(DARK_MODE_EVENT_NAME, setDark);
  }, [props.context.channel]);

  return <DocsContainer {...props} theme={isDark ? dark : light} />;
}

export default definePreview({
  addons: [addonA11y(), addonDocs()],
  /** The app detects the browser's language; a story takes the one from the toolbar, so tests do not depend on the machine. */
  async beforeEach({ globals }) {
    await i18next.changeLanguage(globals.locale);
  },
  globalTypes: {
    locale: {
      description: "Language of the interface",
      toolbar: {
        dynamicTitle: true,
        icon: "globe",
        items: [
          { title: "English", value: "en" },
          { title: "Polski", value: "pl" }
        ]
      }
    }
  },
  initialGlobals: {
    locale: "en"
  },
  parameters: {
    a11y: {
      options: {
        xpath: true
      },
      // 'todo' - show a11y violations in the test UI only
      // 'error' - fail CI on a11y violations
      // 'off' - skip a11y checks entirely
      test: "todo"
    },
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/
      }
    },
    darkMode: {
      classTarget: "html",
      current: "dark",
      dark,
      light,
      stylePreview: true
    },
    docs: {
      container: DarkModeDocsContainer,
      controls: {
        sort: "requiredFirst"
      }
    }
  }
});
