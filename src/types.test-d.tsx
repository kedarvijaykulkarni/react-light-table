/**
 * Type-level tests for the public TypeScript contract (issue #12).
 * Not run by Vitest; checked by `npm run lint` (`tsc --noEmit`), which includes this file.
 * Excluded from the Rollup build so no declarations are emitted for it.
 */
import { Table, useSort, useSearch, useSelection, usePagination } from './index';
import type { ColumnDef, TableProps } from './index';

// [1] A plain `interface` row type (no index signature) must be accepted.
interface Row {
  id: number;
  name: string;
  age: number;
}

const rows: Row[] = [{ id: 1, name: 'Ada', age: 36 }];
const columns: ColumnDef<Row>[] = [
  { key: 'name', path: 'name', label: 'Name', sortable: true },
  { key: 'age', path: 'age', label: 'Age' },
];

export const tableEl = <Table<Row> columns={columns} data={rows} rowKey="id" />;
export const inferredEl = <Table columns={columns} data={rows} />;

export function useHooks(): void {
  useSort<Row>(rows);
  useSearch<Row>(rows, ['name']);
  useSelection<Row>(rows, 'id');
  usePagination<Row>(rows, 10);
}

// `path` remains restricted to the row's string keys.
// @ts-expect-error 'missing' is not a key of Row
export const badColumn: ColumnDef<Row> = { key: 'x', path: 'missing', label: 'X' };

// [51] `searchableFields` is restricted to the row's string keys.
export const goodSearch: TableProps<Row> = { columns, searchableFields: ['name', 'age'] };
// @ts-expect-error 'missing' is not a key of Row
export const badSearch: TableProps<Row> = { columns, searchableFields: ['missing'] };
