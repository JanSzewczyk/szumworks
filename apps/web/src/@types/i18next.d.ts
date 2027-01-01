import "i18next";

import type Resources from "./resources.d.ts";

declare module "i18next" {
  /** Each package adds its own namespaces; TypeScript merges them where both are compiled. */
  interface ResourceNamespaceMap extends Resources {}
}
