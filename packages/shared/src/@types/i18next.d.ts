import "i18next";

import type Resources from "./resources.d.ts";

declare module "i18next" {
  /** Declared once for every app. It has to be a real namespace, or `t` accepts any key. */
  interface CustomTypeOptions {
    defaultNS: "errors";
  }

  /** Each package adds its own namespaces; TypeScript merges them where both are compiled. */
  interface ResourceNamespaceMap extends Resources {}
}
