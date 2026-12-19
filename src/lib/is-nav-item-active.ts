import type { NavItemConfig } from '@/types/nav';

function normalizePath(path: string): string {
  return path.length > 1 ? path.replace(/\/+$/, '') : path;
}

export function isNavItemActive({
  disabled,
  external,
  href,
  matcher,
  pathname,
}: Pick<NavItemConfig, 'disabled' | 'external' | 'href' | 'matcher'> & { pathname: string }): boolean {
  if (disabled || !href || external) {
    return false;
  }

  const normalizedPathname = normalizePath(pathname);

  if (matcher) {
    const normalizedMatcherHref = normalizePath(matcher.href);

    if (matcher.type === 'startsWith') {
      return normalizedPathname.startsWith(normalizedMatcherHref);
    }

    if (matcher.type === 'equals') {
      return normalizedPathname === normalizedMatcherHref;
    }

    return false;
  }

  return normalizedPathname === normalizePath(href);
}
