// A consumer with no `declare module '*.css'` must still type-check the package (TS2882 guard).
import { Table } from '@kedman1234/react-light-table';
import type { ColumnDef } from '@kedman1234/react-light-table';

export const table = Table;
export type Columns = ColumnDef<{ id: number }>[];
