// Helpers for narrowing the untyped JSON that Payload returns. They keep the
// renderers free of `any` while staying tolerant of partial documents.

export type CmsRecord = Record<string, unknown>;

export function asRecord(value: unknown): CmsRecord {
  return value !== null && typeof value === 'object' ? (value as CmsRecord) : {};
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function asNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export function asBoolean(value: unknown): boolean {
  return value === true;
}

/** Payload 3 blocks use `blockType`; the old Strapi data used `__component`. */
export function blockType(value: unknown): string {
  const record = asRecord(value);
  return asString(record.__component) || asString(record.blockType);
}
