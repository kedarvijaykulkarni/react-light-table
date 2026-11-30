// Strict consumer of the packed package. Type-checked by `npm run check:consumer`.
import { useState, type JSX } from 'react';
import { Table, useSort, useSearch, useSelection, usePagination } from '@kedman1234/react-light-table';
import type { ColumnDef, SortState, TableProps } from '@kedman1234/react-light-table';
import '@kedman1234/react-light-table/dist/table.css';
import '@kedman1234/react-light-table/styles.css';

// A plain interface: no index signature.
interface Row {
  id: number;
  name: string;
  email: string;
  age: number;
}

const rows: Row[] = [{ id: 1, name: 'Ada', email: 'ada@example.com', age: 36 }];

const columns: ColumnDef<Row>[] = [
  { key: 'name', path: 'name', label: 'Name', sortable: true, pin: 'left' },
  { key: 'email', path: 'email', label: 'Email', render: (value, row) => <a href={`mailto:${row.email}`}>{String(value)}</a> },
  { key: 'age', path: 'age', label: 'Age', sortable: true, formatter: (value) => `${Number(value)} y` },
];

// @ts-expect-error 'missing' is not a key of Row
export const badColumn: ColumnDef<Row> = { key: 'x', path: 'missing', label: 'X' };
// searchableFields stays string[] in 2.x: a string[] variable must keep compiling.
const fieldsFromConfig: string[] = ['name'];
export const compatSearch: TableProps<Row> = { columns, searchableFields: fieldsFromConfig };

export function Controlled(): JSX.Element {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortState>({ key: '', direction: 'none' });
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Row[]>([]);

  return (
    <Table<Row>
      columns={columns}
      data={rows}
      rowKey="id"
      isSearchable
      isSelectable
      searchableFields={['name', 'email']}
      pageSize={10}
      searchValue={search}
      onSearchChange={setSearch}
      sortState={sort}
      onSortChange={setSort}
      page={page}
      onPageChange={setPage}
      selectedRows={selected}
      onSelectionChange={setSelected}
      expandable={{ render: (row) => <p>{row.name}</p> }}
    />
  );
}

export function Hooks(): number {
  const { filteredData } = useSearch<Row>(rows, ['name']);
  const { sortedData } = useSort<Row>(filteredData);
  const { selectedRows } = useSelection<Row>(sortedData, 'id');
  const { paginatedData } = usePagination<Row>(sortedData, 10);
  return selectedRows.length + paginatedData.length;
}
