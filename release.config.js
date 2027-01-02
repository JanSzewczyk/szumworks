import { getConfig } from "@szum-tech/semantic-release-config";

const config = getConfig();

/** The shared config commits only `package.json`, which leaves the version in the lock file behind. */
export default {
  ...config,
  plugins: config.plugins.map((plugin) => {
    const [name, options] = plugin;
    return name === "@semantic-release/git"
      ? [name, { ...options, assets: [...options.assets, "package-lock.json"] }]
      : plugin;
  })
};
