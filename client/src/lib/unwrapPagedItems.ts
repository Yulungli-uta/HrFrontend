/**
 * Lee una página del servicio de seguridad, que a veces viene envuelta dos veces
 * ({ items } o { success, data: { items } }).
 */
export function unwrapPage<T>(data: unknown): { items: T[]; totalCount: number } {
  const d = data as { items?: T[]; totalCount?: number; data?: { items?: T[]; totalCount?: number } } | undefined;
  const page = Array.isArray(d?.items) ? d : d?.data;
  return { items: page?.items ?? [], totalCount: page?.totalCount ?? 0 };
}
