/** The sound wave of "szum". `public/favicon.svg` draws the same mark; change both together. */
export function AppLogo() {
  return (
    <span
      aria-hidden="true"
      className="bg-primary text-primary-foreground flex aspect-square size-8 shrink-0 items-center justify-center rounded"
    >
      <svg
        className="size-8!"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2.5"
        viewBox="0 0 32 32"
      >
        <path d="M8 14v4M12 11v10M16 7v18M20 11v10M24 14v4" />
      </svg>
    </span>
  );
}
