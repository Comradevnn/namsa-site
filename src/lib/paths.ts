/** Prefix a root-relative href with the base path. Everything else is returned unchanged. */
export function prefixBase(base: string, href: string): string {
  if (!href.startsWith("/") || href.startsWith("//")) return href;
  const b = base.replace(/\/+$/, "");
  if (b === "") return href;
  if (href === b || href.startsWith(b + "/") || href.startsWith(b + "?") || href.startsWith(b + "#")) {
    return href;
  }
  return b + href;
}

export function withBase(href: string): string {
  return prefixBase(import.meta.env.BASE_URL ?? "/", href);
}
