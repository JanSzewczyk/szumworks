// biome-ignore lint/style/noRestrictedImports: the file is outside `src`, where `~/` does not reach
import { version } from "../../../../package.json";

/** The version of the whole app: the server and the web app are released together. */
export const APP_VERSION = version;
