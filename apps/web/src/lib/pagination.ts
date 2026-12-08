import type { PaginationMeta } from "@/types";

const MAX_PAGINATION_PAGE = 100_000;
const MAX_PAGINATION_PAGE_SIZE = 500;

export function parsePaginationParams(
  searchParams: URLSearchParams,
  defaultPageSize = 25,
  maxPageSize = 100
): { page: number; pageSize: number; skip: number; take: number; hasExplicitPage: boolean } {
  const safeMaxPageSize =
    Number.isFinite(maxPageSize) && maxPageSize >= 1
      ? Math.min(MAX_PAGINATION_PAGE_SIZE, Math.floor(maxPageSize))
      : 100;
  const safeDefaultPageSize =
    Number.isFinite(defaultPageSize) && defaultPageSize >= 1
      ? Math.min(safeMaxPageSize, Math.floor(defaultPageSize))
      : Math.min(safeMaxPageSize, 25);

  const hasExplicitPage = searchParams.has("page") || searchParams.has("pageSize");
  const rawPage = Number(searchParams.get("page") ?? "1");
  const rawPageSize = Number(searchParams.get("pageSize") ?? String(safeDefaultPageSize));

  const page =
    Number.isFinite(rawPage) && rawPage >= 1
      ? Math.min(MAX_PAGINATION_PAGE, Math.floor(rawPage))
      : 1;
  const pageSize =
    Number.isFinite(rawPageSize) && rawPageSize >= 1
      ? Math.min(safeMaxPageSize, Math.floor(rawPageSize))
      : safeDefaultPageSize;

  return {
    page,
    pageSize,
    skip: (page - 1) * pageSize,
    take: pageSize,
    hasExplicitPage,
  };
}

export function computePaginationMeta(
  page: number,
  pageSize: number,
  totalItems: number
): PaginationMeta {
  const safeTotal = Number.isFinite(totalItems) ? Math.max(0, Math.floor(totalItems)) : 0;
  const safePageSize =
    Number.isFinite(pageSize) && pageSize >= 1
      ? Math.min(MAX_PAGINATION_PAGE_SIZE, Math.floor(pageSize))
      : 1;
  const safePageInput = Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
  const totalPages = Math.max(1, Math.ceil(safeTotal / safePageSize));
  const currentPage = Math.min(safePageInput, totalPages);
  return {
    page: currentPage,
    pageSize: safePageSize,
    totalItems: safeTotal,
    totalPages,
    hasNextPage: currentPage < totalPages,
    hasPreviousPage: currentPage > 1,
  };
}

export function paginateArray<T>(
  items: T[],
  page: number,
  pageSize: number
): { items: T[]; pagination: PaginationMeta } {
  const meta = computePaginationMeta(page, pageSize, items.length);
  const start = (meta.page - 1) * meta.pageSize;
  return {
    items: items.slice(start, start + meta.pageSize),
    pagination: meta,
  };
}
