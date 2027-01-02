const GITHUB = /github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?\/?$/;

/** What to call the repository and where it can be opened; another host is shown as it is written. */
export function repositoryLink(remoteUrl: string): { label: string; href: string | null } {
  const name = GITHUB.exec(remoteUrl)?.[1];
  return name ? { href: `https://github.com/${name}`, label: name } : { href: null, label: remoteUrl };
}
