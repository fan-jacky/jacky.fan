import { asArray, asRecord, asString } from './cms/values';

export interface NavItem {
  href: string;
  label: string;
  external?: boolean;
}

export const fallbackNavItems: NavItem[] = [
  { href: '/', label: 'Home' },
  { href: '/projects', label: 'Projects' },
  { href: '/about', label: 'About' },
];

export function resolveMenuItemUrl(item: unknown): { href?: string; external?: boolean } {
  const record = asRecord(item);

  // External URL takes priority
  const externalUrl = asString(record.externalUrl);
  if (externalUrl) {
    return { href: externalUrl, external: true };
  }

  // Internal page relationship
  const page = record.page;
  if (!page || typeof page === 'string') {
    return {};
  }

  const pageRecord = asRecord(page);
  const url = asString(pageRecord.url);
  if (url) {
    return { href: url, external: false };
  }

  const slug = asString(pageRecord.slug);
  if (slug) {
    return { href: `/${slug}`, external: false };
  }

  return {};
}

export function isActive(item: NavItem, pathname: string): boolean {
  return !item.external && pathname === item.href;
}

export function getNavItems(siteSetting: unknown): NavItem[] {
  const menuItem = asRecord(siteSetting).menuItem;
  if (!Array.isArray(menuItem)) return fallbackNavItems;

  return asArray(menuItem)
    .map((item): NavItem | null => {
      const record = asRecord(item);
      const resolved = resolveMenuItemUrl(record);
      const label = asString(record.name);
      if (!resolved.href || !label) return null;
      return { href: resolved.href, label, external: resolved.external };
    })
    .filter((item): item is NavItem => Boolean(item));
}
