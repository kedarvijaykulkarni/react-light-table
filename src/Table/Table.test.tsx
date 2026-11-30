import { readFileSync } from 'node:fs';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within, fireEvent, waitFor, renderHook, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React, { useState } from 'react';
import Table from './Table';
import type { ColumnDef, SortState } from './Table.types';
import { useSort } from '../hooks/useSort';
import { useSearch } from '../hooks/useSearch';
import { usePagination } from '../hooks/usePagination';
import { useSelection } from '../hooks/useSelection';

// --- Test Data ---

interface TestItem {
  id: number;
  name: string;
  age: number;
  email: string;
  city: string | null;
}

const TEST_COLUMNS: ColumnDef<TestItem>[] = [
  { key: 'col-name', path: 'name', label: 'Name', sortable: true },
  { key: 'col-age', path: 'age', label: 'Age', sortable: true },
  { key: 'col-email', path: 'email', label: 'Email', sortable: true },
  { key: 'col-city', path: 'city', label: 'City', sortable: true },
];

const TEST_DATA: TestItem[] = [
  { id: 1, name: 'Alice', age: 30, email: 'alice@test.com', city: 'New York' },
  { id: 2, name: 'Bob', age: 25, email: 'bob@test.com', city: 'London' },
  { id: 3, name: 'Charlie', age: 35, email: 'charlie@test.com', city: null },
  { id: 4, name: 'Diana', age: 28, email: 'diana@test.com', city: 'Paris' },
  { id: 5, name: 'Eve', age: 22, email: 'eve@test.com', city: 'Tokyo' },
];

const LARGE_DATA: TestItem[] = Array.from({ length: 50 }, (_, i) => ({
  id: i + 1,
  name: `User ${i + 1}`,
  age: 20 + (i % 40),
  email: `user${i + 1}@test.com`,
  city: ['New York', 'London', 'Paris', 'Tokyo', 'Berlin'][i % 5],
}));

// --- Helpers ---

function renderTable(props: Partial<React.ComponentProps<typeof Table<TestItem>>> = {}) {
  return render(
    <Table<TestItem>
      columns={TEST_COLUMNS}
      data={TEST_DATA}
      rowKey="id"
      {...props}
    />
  );
}

// --- Mock fetch ---

function mockFetch(data: unknown, options?: { ok?: boolean; status?: number }): void {
  const { ok = true, status = 200 } = options ?? {};
  const body = JSON.stringify(data);
  global.fetch = vi.fn().mockResolvedValue({
    ok,
    status,
    statusText: ok ? 'OK' : 'Internal Server Error',
    headers: { get: (name: string) => name.toLowerCase() === 'content-type' ? 'application/json; charset=utf-8' : null },
    text: () => Promise.resolve(ok ? body : ''),
    json: () => Promise.resolve(data),
  });
}

function mockFetchError(errorMessage: string): void {
  global.fetch = vi.fn().mockRejectedValue(new Error(errorMessage));
}

// --- Tests ---

describe('Table Component', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  // --------------------------------
  // RENDERING
  // --------------------------------

  describe('Rendering', () => {
    it('renders table with local data', () => {
      renderTable();
      expect(screen.getByRole('grid')).toBeInTheDocument();
      // Check all row data is rendered
      expect(screen.getByText('Alice')).toBeInTheDocument();
      expect(screen.getByText('Bob')).toBeInTheDocument();
      expect(screen.getByText('Charlie')).toBeInTheDocument();
    });

    it('renders correct number of columns and rows', () => {
      renderTable();
      const grid = screen.getByRole('grid');
      const rows = within(grid).getAllByRole('row');
      // 1 header row + 5 data rows
      expect(rows).toHaveLength(6);
      // 4 column headers
      const headers = within(rows[0]).getAllByRole('columnheader');
      expect(headers).toHaveLength(4);
    });

    it('renders table from URL (mock fetch)', async () => {
      const remoteData = [
        { id: 10, name: 'Remote User', age: 40, email: 'remote@test.com', city: 'Mars' },
      ];
      mockFetch(remoteData);

      render(
        <Table<TestItem>
          columns={TEST_COLUMNS}
          url="https://api.example.com/users"
          rowKey="id"
        />
      );

      // Initially shows loading
      expect(screen.getByText('Loading...')).toBeInTheDocument();

      // After fetch resolves
      await waitFor(() => {
        expect(screen.getByText('Remote User')).toBeInTheDocument();
      });
    });

    it('renders loading state', () => {
      renderTable({ loading: true, data: undefined });
      expect(screen.getByText('Loading...')).toBeInTheDocument();
    });

    it('renders error state on fetch failure', async () => {
      mockFetchError('Network error');

      render(
        <Table<TestItem>
          columns={TEST_COLUMNS}
          url="https://api.example.com/fail"
          rowKey="id"
        />
      );

      await waitFor(() => {
        expect(screen.getByRole('alert')).toBeInTheDocument();
      });
    });

    it('renders empty state with emptyMessage', () => {
      renderTable({ data: [], emptyMessage: 'Nothing here!' });
      expect(screen.getByText('Nothing here!')).toBeInTheDocument();
    });

    it('renders custom empty message as ReactNode', () => {
      renderTable({
        data: [],
        emptyMessage: <span data-testid="custom-empty">Custom Empty</span>,
      });
      expect(screen.getByTestId('custom-empty')).toBeInTheDocument();
    });
  });

  // --------------------------------
  // SORTING
  // --------------------------------

  describe('Sorting', () => {
    it('sorts string column ascending', async () => {
      const user = userEvent.setup();
      renderTable();

      const sortBtn = screen.getByLabelText('Sort by Name');
      await user.click(sortBtn);

      const grid = screen.getByRole('grid');
      const rows = within(grid).getAllByRole('row');
      // First data row should be Alice (A comes first)
      expect(within(rows[1]).getByText('Alice')).toBeInTheDocument();
    });

    it('sorts string column descending on second click', async () => {
      const user = userEvent.setup();
      renderTable();

      const sortBtn = screen.getByLabelText('Sort by Name');
      await user.click(sortBtn); // asc
      await user.click(sortBtn); // desc

      const grid = screen.getByRole('grid');
      const rows = within(grid).getAllByRole('row');
      // First data row should be Eve (E comes last in alpha, first in desc)
      expect(within(rows[1]).getByText('Eve')).toBeInTheDocument();
    });

    it('sorts numeric column ascending', async () => {
      const user = userEvent.setup();
      renderTable();

      const sortBtn = screen.getByLabelText('Sort by Age');
      await user.click(sortBtn);

      const grid = screen.getByRole('grid');
      const rows = within(grid).getAllByRole('row');
      // Youngest first: Eve (22)
      expect(within(rows[1]).getByText('22')).toBeInTheDocument();
    });

    it('sorts numeric column descending', async () => {
      const user = userEvent.setup();
      renderTable();

      const sortBtn = screen.getByLabelText('Sort by Age');
      await user.click(sortBtn); // asc
      await user.click(sortBtn); // desc

      const grid = screen.getByRole('grid');
      const rows = within(grid).getAllByRole('row');
      // Oldest first: Charlie (35)
      expect(within(rows[1]).getByText('35')).toBeInTheDocument();
    });

    it('handles null/undefined values in sort without crashing', async () => {
      const user = userEvent.setup();
      renderTable();

      // City column has a null value (Charlie)
      const sortBtn = screen.getByLabelText('Sort by City');
      await user.click(sortBtn); // asc - should not throw

      // Null values should be pushed to end
      const grid = screen.getByRole('grid');
      const rows = within(grid).getAllByRole('row');
      expect(rows.length).toBeGreaterThan(1);
    });

    it('fires onSort callback', async () => {
      const onSort = vi.fn();
      const user = userEvent.setup();
      renderTable({ onSort });

      const sortBtn = screen.getByLabelText('Sort by Name');
      await user.click(sortBtn);

      expect(onSort).toHaveBeenCalledWith('name', 'asc');
    });
  });

  // --------------------------------
  // SEARCHING
  // --------------------------------

  describe('Searching', () => {
    it('filters rows matching search text', async () => {
      const user = userEvent.setup();
      renderTable({ isSearchable: true });

      const input = screen.getByLabelText('Search table data');
      await user.type(input, 'Alice');

      expect(screen.getByText('Alice')).toBeInTheDocument();
      expect(screen.queryByText('Bob')).not.toBeInTheDocument();
    });

    it('search is case-insensitive', async () => {
      const user = userEvent.setup();
      renderTable({ isSearchable: true });

      const input = screen.getByLabelText('Search table data');
      await user.type(input, 'BOB');

      expect(screen.getByText('Bob')).toBeInTheDocument();
      expect(screen.queryByText('Alice')).not.toBeInTheDocument();
    });

    it('clears filter when search is emptied', async () => {
      const user = userEvent.setup();
      renderTable({ isSearchable: true });

      const input = screen.getByLabelText('Search table data');
      await user.type(input, 'Alice');
      expect(screen.queryByText('Bob')).not.toBeInTheDocument();

      await user.clear(input);
      expect(screen.getByText('Alice')).toBeInTheDocument();
      expect(screen.getByText('Bob')).toBeInTheDocument();
    });

    it('searches only string/number fields', async () => {
      const user = userEvent.setup();
      renderTable({ isSearchable: true });

      const input = screen.getByLabelText('Search table data');
      // Search for an age (number)
      await user.type(input, '25');

      expect(screen.getByText('Bob')).toBeInTheDocument();
    });
  });

  // --------------------------------
  // SELECTION
  // --------------------------------

  describe('Selection', () => {
    it('selects individual row', async () => {
      const user = userEvent.setup();
      renderTable({ isSelectable: true });

      const checkbox = screen.getByLabelText('Select row 1');
      await user.click(checkbox);

      expect(checkbox).toBeChecked();
    });

    it('deselects individual row', async () => {
      const user = userEvent.setup();
      renderTable({ isSelectable: true });

      const checkbox = screen.getByLabelText('Select row 1');
      await user.click(checkbox); // select
      await user.click(checkbox); // deselect

      expect(checkbox).not.toBeChecked();
    });

    it('select-all selects all visible rows', async () => {
      const user = userEvent.setup();
      renderTable({ isSelectable: true });

      const selectAll = screen.getByLabelText('Select all rows');
      await user.click(selectAll);

      // All row checkboxes should be checked
      TEST_DATA.forEach((item) => {
        const checkbox = screen.getByLabelText(`Select row ${item.id}`);
        expect(checkbox).toBeChecked();
      });
    });

    it('deselect-all deselects all rows', async () => {
      const user = userEvent.setup();
      renderTable({ isSelectable: true });

      const selectAll = screen.getByLabelText('Select all rows');
      await user.click(selectAll); // select all
      await user.click(selectAll); // deselect all

      TEST_DATA.forEach((item) => {
        const checkbox = screen.getByLabelText(`Select row ${item.id}`);
        expect(checkbox).not.toBeChecked();
      });
    });

    it('fires onSelectionChange callback', async () => {
      const onSelectionChange = vi.fn();
      const user = userEvent.setup();
      renderTable({ isSelectable: true, onSelectionChange });

      const checkbox = screen.getByLabelText('Select row 1');
      await user.click(checkbox);

      expect(onSelectionChange).toHaveBeenCalled();
      const lastCall = onSelectionChange.mock.calls[onSelectionChange.mock.calls.length - 1];
      expect(lastCall[0]).toHaveLength(1);
      expect(lastCall[0][0].name).toBe('Alice');
    });
  });

  // --------------------------------
  // COLUMN VISIBILITY
  // --------------------------------

  describe('Column Visibility', () => {
    it('hides column when toggled off', async () => {
      const user = userEvent.setup();
      renderTable({ isSearchable: true });

      // Open column controller menu
      const menuBtn = screen.getByLabelText('Toggle column visibility');
      await user.click(menuBtn);

      // Toggle off the Name column
      const nameToggle = screen.getByLabelText('Name');
      await user.click(nameToggle);

      // Name column header should not be visible in table headers
      const grid = screen.getByRole('grid');
      const headers = within(grid).getAllByRole('columnheader');
      const headerTexts = headers.map((h) => h.textContent);
      expect(headerTexts.join('')).not.toContain('NameSort by Name');
    });

    it('shows column when toggled back on', async () => {
      const user = userEvent.setup();
      renderTable({ isSearchable: true });

      const menuBtn = screen.getByLabelText('Toggle column visibility');
      await user.click(menuBtn);

      const nameToggle = screen.getByLabelText('Name');
      await user.click(nameToggle); // hide
      await user.click(nameToggle); // show

      // Name should be back
      expect(screen.getByText('Alice')).toBeInTheDocument();
    });

    it('menu opens and closes', async () => {
      const user = userEvent.setup();
      renderTable({ isSearchable: true });

      const menuBtn = screen.getByLabelText('Toggle column visibility');

      // Initially hidden
      expect(menuBtn).toHaveAttribute('aria-expanded', 'false');

      await user.click(menuBtn);
      expect(menuBtn).toHaveAttribute('aria-expanded', 'true');

      await user.click(menuBtn);
      expect(menuBtn).toHaveAttribute('aria-expanded', 'false');
    });
  });

  // --------------------------------
  // PAGINATION
  // --------------------------------

  describe('Pagination', () => {
    it('shows correct page of data', () => {
      renderTable({ data: LARGE_DATA, pageSize: 10 });

      // Should show "Showing 1-10 of 50 results"
      expect(screen.getByText(/Showing 1-10 of 50 results/)).toBeInTheDocument();
    });

    it('navigates between pages', async () => {
      const user = userEvent.setup();
      renderTable({ data: LARGE_DATA, pageSize: 10 });

      // Go to page 2
      const page2Btn = screen.getByLabelText('Page 2');
      await user.click(page2Btn);

      expect(screen.getByText(/Showing 11-20 of 50 results/)).toBeInTheDocument();
    });

    it('navigates with prev/next buttons', async () => {
      const user = userEvent.setup();
      renderTable({ data: LARGE_DATA, pageSize: 10 });

      const nextBtn = screen.getByLabelText('Next page');
      await user.click(nextBtn);
      expect(screen.getByText(/Showing 11-20 of 50 results/)).toBeInTheDocument();

      const prevBtn = screen.getByLabelText('Previous page');
      await user.click(prevBtn);
      expect(screen.getByText(/Showing 1-10 of 50 results/)).toBeInTheDocument();
    });

    it('disables prev button on first page', () => {
      renderTable({ data: LARGE_DATA, pageSize: 10 });
      const prevBtn = screen.getByLabelText('Previous page');
      expect(prevBtn).toBeDisabled();
    });

    it('fires onPageChange callback', async () => {
      const onPageChange = vi.fn();
      const user = userEvent.setup();
      renderTable({ data: LARGE_DATA, pageSize: 10, onPageChange });

      const page2Btn = screen.getByLabelText('Page 2');
      await user.click(page2Btn);

      expect(onPageChange).toHaveBeenCalledWith(2);
    });
  });

  // --------------------------------
  // ACCESSIBILITY
  // --------------------------------

  describe('Accessibility', () => {
    it('has correct ARIA roles', () => {
      renderTable({ isSelectable: true });
      expect(screen.getByRole('grid')).toBeInTheDocument();
      expect(screen.getAllByRole('row').length).toBeGreaterThan(0);
      expect(screen.getAllByRole('columnheader').length).toBeGreaterThan(0);
      expect(screen.getAllByRole('gridcell').length).toBeGreaterThan(0);
    });

    it('aria-sort is on the columnheader, never on the sort button', () => {
      renderTable();
      const sortBtns = screen.getAllByRole('button', { name: /Sort by/i });
      expect(sortBtns.length).toBeGreaterThan(0);
      sortBtns.forEach((btn) => {
        expect(btn).not.toHaveAttribute('aria-sort');
      });

      const sortableHeaders = screen
        .getAllByRole('columnheader')
        .filter((h) => within(h).queryByRole('button', { name: /Sort by/i }));
      expect(sortableHeaders.length).toBe(sortBtns.length);
      sortableHeaders.forEach((h) => {
        expect(h).toHaveAttribute('aria-sort', 'none');
      });
    });

    it('search input has proper aria-label', () => {
      renderTable({ isSearchable: true });
      expect(screen.getByLabelText('Search table data')).toBeInTheDocument();
    });

    it('select-all checkbox has aria-label', () => {
      renderTable({ isSelectable: true });
      expect(screen.getByLabelText('Select all rows')).toBeInTheDocument();
    });

    it('row checkboxes have aria-label', () => {
      renderTable({ isSelectable: true });
      TEST_DATA.forEach((item) => {
        expect(screen.getByLabelText(`Select row ${item.id}`)).toBeInTheDocument();
      });
    });
  });

  // --------------------------------
  // EDGE CASES
  // --------------------------------

  describe('Edge Cases', () => {
    it('handles data with no id field using custom rowKey', () => {
      interface CustomItem {
        code: string;
        label: string;
      }
      const customColumns: ColumnDef<CustomItem>[] = [
        { key: 'col-code', path: 'code', label: 'Code', sortable: false },
        { key: 'col-label', path: 'label', label: 'Label', sortable: false },
      ];
      const customData: CustomItem[] = [
        { code: 'A1', label: 'First' },
        { code: 'B2', label: 'Second' },
      ];

      render(
        <Table<CustomItem>
          columns={customColumns}
          data={customData}
          rowKey="code"
        />
      );

      expect(screen.getByText('First')).toBeInTheDocument();
      expect(screen.getByText('Second')).toBeInTheDocument();
    });

    it('renders formatter with row data', () => {
      const formatterColumns: ColumnDef<TestItem>[] = [
        {
          key: 'col-name',
          path: 'name',
          label: 'Name',
          sortable: false,
          formatter: (value: unknown, row: TestItem) =>
            `${String(value)} (${row.age})`,
        },
      ];

      render(
        <Table<TestItem>
          columns={formatterColumns}
          data={[TEST_DATA[0]]}
          rowKey="id"
        />
      );

      expect(screen.getByText('Alice (30)')).toBeInTheDocument();
    });

    it('does not mutate columns prop', () => {
      const originalColumns = TEST_COLUMNS.map((c) => ({ ...c }));
      renderTable();
      // Columns should be unchanged
      expect(TEST_COLUMNS).toEqual(originalColumns);
    });
  });
});

// --------------------------------
// RENDER FUNCTION (ColumnDef.render)
// --------------------------------

describe('ColumnDef render function', () => {
  it('renders output of render instead of raw cell value', () => {
    const columns: ColumnDef<TestItem>[] = [
      {
        key: 'col-name',
        path: 'name',
        label: 'Name',
        render: (value) => <strong>{String(value)}</strong>,
      },
    ];

    render(<Table<TestItem> columns={columns} data={[TEST_DATA[0]]} rowKey="id" />);

    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Alice').tagName).toBe('STRONG');
  });

  it('passes correct value and full row to render', () => {
    const renderFn = vi.fn((value: unknown, row: TestItem) => (
      <span>{`${String(value)}-${row.age}`}</span>
    ));
    const columns: ColumnDef<TestItem>[] = [
      { key: 'col-name', path: 'name', label: 'Name', render: renderFn },
    ];

    render(<Table<TestItem> columns={columns} data={[TEST_DATA[0]]} rowKey="id" />);

    expect(screen.getByText('Alice-30')).toBeInTheDocument();
    expect(renderFn).toHaveBeenCalledWith('Alice', TEST_DATA[0]);
  });

  it('render takes precedence over formatter when both are present', () => {
    const columns: ColumnDef<TestItem>[] = [
      {
        key: 'col-name',
        path: 'name',
        label: 'Name',
        formatter: () => 'from-formatter',
        render: () => <span data-testid="from-render">from-render</span>,
      },
    ];

    render(<Table<TestItem> columns={columns} data={[TEST_DATA[0]]} rowKey="id" />);

    expect(screen.getByTestId('from-render')).toBeInTheDocument();
    expect(screen.queryByText('from-formatter')).not.toBeInTheDocument();
  });

  it('render returning null does not throw', () => {
    const columns: ColumnDef<TestItem>[] = [
      { key: 'col-name', path: 'name', label: 'Name', render: () => null },
    ];

    expect(() =>
      render(<Table<TestItem> columns={columns} data={[TEST_DATA[0]]} rowKey="id" />)
    ).not.toThrow();
  });

  it('render returning a ReactNode (element with children) renders correctly', () => {
    const columns: ColumnDef<TestItem>[] = [
      {
        key: 'col-name',
        path: 'name',
        label: 'Name',
        render: (value, row) => (
          <a href={`mailto:${row.email}`}>{String(value)}</a>
        ),
      },
    ];

    render(<Table<TestItem> columns={columns} data={[TEST_DATA[0]]} rowKey="id" />);

    const link = screen.getByRole('link', { name: 'Alice' });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', 'mailto:alice@test.com');
  });

  it('render is called for every visible row with correct values', () => {
    const renderFn = vi.fn((value: unknown) => <span>{String(value)}</span>);
    const columns: ColumnDef<TestItem>[] = [
      { key: 'col-name', path: 'name', label: 'Name', render: renderFn },
    ];

    render(<Table<TestItem> columns={columns} data={TEST_DATA} rowKey="id" />);

    // Each row's name must have been passed to renderFn at least once
    const calledValues = renderFn.mock.calls.map(([v]) => v);
    TEST_DATA.forEach((row) => {
      expect(calledValues).toContain(row.name);
    });
  });

  it('columns without render fall back to formatter then raw value', () => {
    const columns: ColumnDef<TestItem>[] = [
      { key: 'col-name', path: 'name', label: 'Name', formatter: (v) => `fmt:${String(v)}` },
      { key: 'col-age', path: 'age', label: 'Age' },
    ];

    render(<Table<TestItem> columns={columns} data={[TEST_DATA[0]]} rowKey="id" />);

    expect(screen.getByText('fmt:Alice')).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument();
  });
});

// --------------------------------
// COLUMN PINNING
// --------------------------------

describe('Column pinning', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('applies rlt-th--pin-left class to a left-pinned column header', () => {
    const columns: ColumnDef<TestItem>[] = [
      { key: 'col-name', path: 'name', label: 'Name', pin: 'left' },
      { key: 'col-age',  path: 'age',  label: 'Age' },
    ];
    render(<Table<TestItem> columns={columns} data={TEST_DATA} rowKey="id" />);

    const nameHeader = screen.getByRole('columnheader', { name: /name/i });
    expect(nameHeader.className).toContain('rlt-th--pin-left');
  });

  it('applies rlt-th--pin-right class to a right-pinned column header', () => {
    const columns: ColumnDef<TestItem>[] = [
      { key: 'col-name', path: 'name', label: 'Name' },
      { key: 'col-age',  path: 'age',  label: 'Age', pin: 'right' },
    ];
    render(<Table<TestItem> columns={columns} data={TEST_DATA} rowKey="id" />);

    const ageHeader = screen.getByRole('columnheader', { name: /age/i });
    expect(ageHeader.className).toContain('rlt-th--pin-right');
  });

  it('applies rlt-td--pin-left class to all body cells in a left-pinned column', () => {
    const columns: ColumnDef<TestItem>[] = [
      { key: 'col-name', path: 'name', label: 'Name', pin: 'left' },
      { key: 'col-age',  path: 'age',  label: 'Age' },
    ];
    render(<Table<TestItem> columns={columns} data={TEST_DATA} rowKey="id" />);

    const grid = screen.getByRole('grid');
    // Every data row should have a first gridcell with the pin class
    const dataRows = within(grid).getAllByRole('row').slice(1); // skip header
    dataRows.forEach((row) => {
      const cells = within(row).getAllByRole('gridcell');
      expect(cells[0].className).toContain('rlt-td--pin-left');
    });
  });

  it('applies rlt-td--pin-right class to body cells in a right-pinned column', () => {
    const columns: ColumnDef<TestItem>[] = [
      { key: 'col-name', path: 'name', label: 'Name' },
      { key: 'col-age',  path: 'age',  label: 'Age', pin: 'right' },
    ];
    render(<Table<TestItem> columns={columns} data={TEST_DATA} rowKey="id" />);

    const grid = screen.getByRole('grid');
    const dataRows = within(grid).getAllByRole('row').slice(1);
    dataRows.forEach((row) => {
      const cells = within(row).getAllByRole('gridcell');
      // last cell is the right-pinned age column
      expect(cells[cells.length - 1].className).toContain('rlt-td--pin-right');
    });
  });

  it('non-pinned columns have no pin class on their cells', () => {
    const columns: ColumnDef<TestItem>[] = [
      { key: 'col-name', path: 'name', label: 'Name', pin: 'left' },
      { key: 'col-age',  path: 'age',  label: 'Age' }, // unpinned
    ];
    render(<Table<TestItem> columns={columns} data={TEST_DATA} rowKey="id" />);

    const grid = screen.getByRole('grid');
    const dataRows = within(grid).getAllByRole('row').slice(1);
    dataRows.forEach((row) => {
      const cells = within(row).getAllByRole('gridcell');
      const ageCell = cells[1]; // second cell = age (unpinned)
      expect(ageCell.className).not.toContain('rlt-td--pin-left');
      expect(ageCell.className).not.toContain('rlt-td--pin-right');
    });
  });

  it('unpinned table renders no pin classes at all', () => {
    renderTable();

    const grid = screen.getByRole('grid');
    const allCells = within(grid).getAllByRole('gridcell');
    allCells.forEach((cell) => {
      expect(cell.className).not.toContain('rlt-td--pin-left');
      expect(cell.className).not.toContain('rlt-td--pin-right');
    });
  });

  it('pin class is preserved when other column visibility is toggled', async () => {
    const user = userEvent.setup();
    const columns: ColumnDef<TestItem>[] = [
      { key: 'col-name',  path: 'name',  label: 'Name',  pin: 'left' },
      { key: 'col-email', path: 'email', label: 'Email' },
      { key: 'col-age',   path: 'age',   label: 'Age' },
    ];
    render(
      <Table<TestItem>
        columns={columns}
        data={TEST_DATA}
        rowKey="id"
        isSearchable
      />
    );

    // Hide the Email column
    await user.click(screen.getByLabelText('Toggle column visibility'));
    await user.click(screen.getByLabelText('Email'));

    // Name header should still carry the pin class
    const nameHeader = screen.getByRole('columnheader', { name: /name/i });
    expect(nameHeader.className).toContain('rlt-th--pin-left');
  });

  it('both left and right pins can coexist in the same table', () => {
    const columns: ColumnDef<TestItem>[] = [
      { key: 'col-name',  path: 'name',  label: 'Name',  pin: 'left' },
      { key: 'col-email', path: 'email', label: 'Email' },
      { key: 'col-age',   path: 'age',   label: 'Age',   pin: 'right' },
    ];
    render(<Table<TestItem> columns={columns} data={TEST_DATA} rowKey="id" />);

    expect(screen.getByRole('columnheader', { name: /name/i }).className)
      .toContain('rlt-th--pin-left');
    expect(screen.getByRole('columnheader', { name: /age/i }).className)
      .toContain('rlt-th--pin-right');
  });

  it('rlt-table-wrapper div is always present in the DOM', () => {
    const { container } = renderTable();
    expect(container.querySelector('.rlt-table-wrapper')).not.toBeNull();
  });
});

// --------------------------------
// CONTROLLED PROPS
// --------------------------------

describe('Controlled searchValue', () => {
  it('filters rows according to searchValue without user interaction', () => {
    renderTable({ isSearchable: true, searchValue: 'Alice' });

    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.queryByText('Bob')).not.toBeInTheDocument();
  });

  it('input value reflects searchValue prop, not internal state', () => {
    renderTable({ isSearchable: true, searchValue: 'hello' });

    const input = screen.getByLabelText('Search table data') as HTMLInputElement;
    expect(input.value).toBe('hello');
  });

  it('calls onSearchChange when user types but does not change input on its own', async () => {
    const onSearchChange = vi.fn();
    const user = userEvent.setup();
    renderTable({ isSearchable: true, searchValue: 'Alice', onSearchChange });

    const input = screen.getByLabelText('Search table data');
    await user.type(input, 'B');

    expect(onSearchChange).toHaveBeenCalled();
    // Input stays at controlled value because parent didn't update the prop
    expect((input as HTMLInputElement).value).toBe('Alice');
  });

  it('updates filtered rows when searchValue prop changes (rerender)', () => {
    const { rerender } = renderTable({ isSearchable: true, searchValue: 'Alice' });
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.queryByText('Bob')).not.toBeInTheDocument();

    rerender(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        data={TEST_DATA}
        rowKey="id"
        isSearchable
        searchValue="Bob"
      />
    );

    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.queryByText('Alice')).not.toBeInTheDocument();
  });

  it('falls back to uncontrolled when searchValue is undefined', async () => {
    const user = userEvent.setup();
    renderTable({ isSearchable: true }); // no searchValue

    const input = screen.getByLabelText('Search table data');
    await user.type(input, 'Charlie');

    expect(screen.getByText('Charlie')).toBeInTheDocument();
    expect(screen.queryByText('Alice')).not.toBeInTheDocument();
  });

  // hook unit tests
  it('useSearch: controlled value is used as searchText', () => {
    const { result } = renderHook(() =>
      useSearch(TEST_DATA, undefined, 'alice')
    );
    expect(result.current.searchText).toBe('alice');
    expect(result.current.filteredData).toHaveLength(1);
    expect(result.current.filteredData[0].name).toBe('Alice');
  });

  it('useSearch: handleSearch fires onSearchChange but does not mutate searchText in controlled mode', () => {
    const onSearchChange = vi.fn();
    const { result } = renderHook(() =>
      useSearch(TEST_DATA, undefined, 'alice', onSearchChange)
    );
    act(() => result.current.handleSearch('bob'));
    expect(onSearchChange).toHaveBeenCalledWith('bob');
    // searchText stays as the controlled value
    expect(result.current.searchText).toBe('alice');
  });
});

describe('Controlled sortState', () => {
  it('sorts data according to the controlled sortState without user interaction', () => {
    const controlledSort: SortState = { key: 'name', direction: 'desc' };
    renderTable({ sortState: controlledSort });

    const grid = screen.getByRole('grid');
    const rows = within(grid).getAllByRole('row');
    // Descending by name: Eve comes first
    expect(within(rows[1]).getByText('Eve')).toBeInTheDocument();
  });

  it('calls onSortChange with new SortState when sort button is clicked', async () => {
    const onSortChange = vi.fn();
    const user = userEvent.setup();
    const controlledSort: SortState = { key: '', direction: 'none' };
    renderTable({ sortState: controlledSort, onSortChange });

    await user.click(screen.getByLabelText('Sort by Name'));

    expect(onSortChange).toHaveBeenCalledWith({ key: 'name', direction: 'asc' });
  });

  it('onSortChange called with desc on second click when parent keeps sortState in sync', async () => {
    const user = userEvent.setup();

    function ControlledWrapper() {
      const [sort, setSort] = React.useState<SortState>({ key: '', direction: 'none' });
      return (
        <Table<TestItem>
          columns={TEST_COLUMNS}
          data={TEST_DATA}
          rowKey="id"
          sortState={sort}
          onSortChange={setSort}
        />
      );
    }

    render(<ControlledWrapper />);

    await user.click(screen.getByLabelText('Sort by Name')); // -> asc
    await user.click(screen.getByLabelText('Sort by Name')); // -> desc

    const rows = within(screen.getByRole('grid')).getAllByRole('row');
    expect(within(rows[1]).getByText('Eve')).toBeInTheDocument();
  });

  it('falls back to uncontrolled when sortState is undefined', async () => {
    const user = userEvent.setup();
    renderTable(); // no sortState prop

    await user.click(screen.getByLabelText('Sort by Name'));

    const rows = within(screen.getByRole('grid')).getAllByRole('row');
    expect(within(rows[1]).getByText('Alice')).toBeInTheDocument();
  });

  // hook unit tests
  it('useSort: controlled state is reflected in sortState and sortedData', () => {
    const controlled: SortState = { key: 'age', direction: 'asc' };
    const { result } = renderHook(() => useSort(TEST_DATA, undefined, controlled));

    expect(result.current.sortState).toBe(controlled);
    expect(result.current.sortedData[0].age).toBe(22); // Eve, youngest
  });

  it('useSort: handleSort fires onSortChange but does not update internal state in controlled mode', () => {
    const onSortChange = vi.fn();
    const controlled: SortState = { key: '', direction: 'none' };
    const { result } = renderHook(() =>
      useSort(TEST_DATA, undefined, controlled, onSortChange)
    );
    act(() => result.current.handleSort('name'));
    expect(onSortChange).toHaveBeenCalledWith({ key: 'name', direction: 'asc' });
    // sortState stays as the controlled value (parent hasn't updated it)
    expect(result.current.sortState).toBe(controlled);
  });
});

describe('Controlled page', () => {
  it('shows the page indicated by the page prop', () => {
    renderTable({ data: LARGE_DATA, pageSize: 10, page: 3 });

    expect(screen.getByText(/Showing 21-30 of 50 results/)).toBeInTheDocument();
  });

  it('calls onPageChange when a page button is clicked', async () => {
    const onPageChange = vi.fn();
    const user = userEvent.setup();
    renderTable({ data: LARGE_DATA, pageSize: 10, page: 1, onPageChange });

    await user.click(screen.getByLabelText('Page 2'));

    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('page stays on controlled value even after clicking Next (parent does not update)', async () => {
    const user = userEvent.setup();
    renderTable({ data: LARGE_DATA, pageSize: 10, page: 2 });

    await user.click(screen.getByLabelText('Next page'));

    // Parent never updated the prop, so still page 2
    expect(screen.getByText(/Showing 11-20 of 50 results/)).toBeInTheDocument();
  });

  it('clamps out-of-range controlled page to last valid page', () => {
    renderTable({ data: LARGE_DATA, pageSize: 10, page: 999 });

    expect(screen.getByText(/Showing 41-50 of 50 results/)).toBeInTheDocument();
  });

  it('falls back to uncontrolled when page is undefined', async () => {
    const user = userEvent.setup();
    renderTable({ data: LARGE_DATA, pageSize: 10 }); // no page prop

    await user.click(screen.getByLabelText('Page 3'));

    expect(screen.getByText(/Showing 21-30 of 50 results/)).toBeInTheDocument();
  });

  // hook unit tests
  it('usePagination: controlled page determines paginatedData slice', () => {
    const { result } = renderHook(() =>
      usePagination(LARGE_DATA, 10, undefined, 2)
    );
    expect(result.current.currentPage).toBe(2);
    expect(result.current.paginatedData[0].id).toBe(11);
  });

  it('usePagination: goToPage fires onPageChange but does not update internal state in controlled mode', () => {
    const onPageChange = vi.fn();
    const { result } = renderHook(() =>
      usePagination(LARGE_DATA, 10, onPageChange, 1)
    );
    act(() => result.current.goToPage(4));
    expect(onPageChange).toHaveBeenCalledWith(4);
    // currentPage stays at controlled value
    expect(result.current.currentPage).toBe(1);
  });
});

describe('Controlled selectedRows', () => {
  it('rows in selectedRows appear checked without user interaction', () => {
    renderTable({
      isSelectable: true,
      selectedRows: [TEST_DATA[0], TEST_DATA[2]], // Alice and Charlie
    });

    expect(screen.getByLabelText('Select row 1')).toBeChecked();
    expect(screen.getByLabelText('Select row 3')).toBeChecked();
    expect(screen.getByLabelText('Select row 2')).not.toBeChecked();
  });

  it('isAllSelected is true when selectedRows contains every row', () => {
    renderTable({ isSelectable: true, selectedRows: TEST_DATA });

    expect(screen.getByLabelText('Select all rows')).toBeChecked();
  });

  it('isAllSelected is false when selectedRows is a subset', () => {
    renderTable({ isSelectable: true, selectedRows: [TEST_DATA[0]] });

    expect(screen.getByLabelText('Select all rows')).not.toBeChecked();
  });

  it('calls onSelectionChange with updated rows when a row is clicked', async () => {
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();
    // Alice pre-selected; clicking Bob should add Bob
    renderTable({
      isSelectable: true,
      selectedRows: [TEST_DATA[0]],
      onSelectionChange,
    });

    await user.click(screen.getByLabelText('Select row 2'));

    expect(onSelectionChange).toHaveBeenCalled();
    const [newSelection] = onSelectionChange.mock.lastCall!;
    const names = newSelection.map((r: TestItem) => r.name).sort();
    expect(names).toEqual(['Alice', 'Bob']);
  });

  it('clicking a checked controlled row calls onSelectionChange with that row removed', async () => {
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();
    renderTable({
      isSelectable: true,
      selectedRows: [TEST_DATA[0]], // Alice selected
      onSelectionChange,
    });

    await user.click(screen.getByLabelText('Select row 1')); // deselect Alice

    expect(onSelectionChange).toHaveBeenCalled();
    const [newSelection] = onSelectionChange.mock.lastCall!;
    expect(newSelection).toHaveLength(0);
  });

  it('checkbox state stays controlled even after click (parent does not update)', async () => {
    const user = userEvent.setup();
    // Alice selected; parent never updates the prop
    renderTable({ isSelectable: true, selectedRows: [TEST_DATA[0]] });

    await user.click(screen.getByLabelText('Select row 2')); // try to select Bob

    // Bob should still be unchecked since the parent didn't update selectedRows
    expect(screen.getByLabelText('Select row 2')).not.toBeChecked();
    expect(screen.getByLabelText('Select row 1')).toBeChecked();
  });

  it('falls back to uncontrolled when selectedRows is undefined', async () => {
    const user = userEvent.setup();
    renderTable({ isSelectable: true }); // no selectedRows prop

    await user.click(screen.getByLabelText('Select row 1'));

    expect(screen.getByLabelText('Select row 1')).toBeChecked();
  });

  // hook unit tests
  it('useSelection: controlled rows are reflected in isRowSelected', () => {
    const { result } = renderHook(() =>
      useSelection(TEST_DATA, 'id', undefined, [TEST_DATA[1]])
    );
    expect(result.current.isRowSelected('2')).toBe(true);
    expect(result.current.isRowSelected('1')).toBe(false);
  });

  it('useSelection: handleSelect fires onSelectionChange but does not mutate internal keys in controlled mode', () => {
    const onSelectionChange = vi.fn();
    const { result } = renderHook(() =>
      useSelection(TEST_DATA, 'id', onSelectionChange, [])
    );
    act(() => result.current.handleSelect('1'));
    expect(onSelectionChange).toHaveBeenCalled();
    // Internal selectedKeys unchanged (still driven by the controlled prop [])
    expect(result.current.isRowSelected('1')).toBe(false);
  });
});

// --------------------------------
// SECURITY HARDENING
// --------------------------------

describe('Security Hardening', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  // -- Fetch URL validation --

  it('rejects non-http/https URL schemes - file://', async () => {
    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        url="file:///etc/passwd"
        rowKey="id"
      />
    );
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });
    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
  });

  it('rejects javascript: URL scheme', async () => {
    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        url="javascript:alert(1)"
        rowKey="id"
      />
    );
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });
  });

  it('rejects data: URL scheme', async () => {
    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        url="data:text/plain,hello"
        rowKey="id"
      />
    );
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });
  });

  // -- Fetch timeout --

  it('shows error when fetch times out', async () => {
    // Mock fetch that properly listens to the AbortSignal
    global.fetch = vi.fn().mockImplementation(
      (_url: string, opts?: RequestInit) =>
        new Promise((_resolve, reject) => {
          opts?.signal?.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'));
          });
          // Never resolves on its own
        })
    );

    vi.useFakeTimers({ shouldAdvanceTime: true });

    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        url="https://api.example.com/slow"
        rowKey="id"
      />
    );

    // Skip the 30-second timeout; abort fires, fetch rejects, error state renders
    vi.advanceTimersByTime(31_000);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    }, { timeout: 5_000 });
  }, 10_000);


  // -- Fetch content-type guard --

  it('shows error when response is not JSON content-type', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'text/html' },
      text: () => Promise.resolve('<html/>'),
    });

    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        url="https://api.example.com/html"
        rowKey="id"
      />
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });
  });

  // -- Fetch array guard --

  it('shows error when response is a JSON object not an array', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      text: () => Promise.resolve('{"users":[]}'),
    });

    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        url="https://api.example.com/object"
        rowKey="id"
      />
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });
  });

  it('shows error when response exceeds size limit', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      text: () => Promise.resolve('x'.repeat(10_000_001)),
    });

    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        url="https://api.example.com/huge"
        rowKey="id"
      />
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });
  });

  // -- Search ReDoS / length cap --

  it('does not filter when searchText exceeds 200 chars', async () => {
    const user = userEvent.setup();
    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        data={TEST_DATA}
        rowKey="id"
        isSearchable
      />
    );

    const input = screen.getByLabelText('Search table data');
    const longQuery = 'a'.repeat(201);
    await user.type(input, longQuery);

    // All rows should still be visible because the cap returns data unchanged
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getByText('Charlie')).toBeInTheDocument();
  });

  it('handles very long cell values without hanging', async () => {
    const bigValueData = [
      { id: 1, name: 'a'.repeat(100_000), age: 1, email: 'x@x.com', city: 'X' },
    ];
    const user = userEvent.setup();
    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        data={bigValueData as unknown as TestItem[]}
        rowKey="id"
        isSearchable
      />
    );

    const input = screen.getByLabelText('Search table data');
    await user.type(input, 'something');

    // The over-long cell is skipped, so nothing matches and the empty state renders (#21 [30]).
    await waitFor(
      () => expect(screen.getByText('No data available')).toBeInTheDocument(),
      { timeout: 2000 }
    );
  });

  // -- Sort key sanitisation --

  it('handleSort ignores unsupported sort keys without throwing (warn + no-op)', () => {
    // The hook rejects __proto__ (SORT_KEY_DENYLIST) and any non-word key, but must
    // no longer throw from an onClick handler - it warns and leaves sort state alone.
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { result } = renderHook(() => useSort(TEST_DATA as unknown as Record<string, unknown>[]));
    const originalProto = Object.getPrototypeOf({});

    for (const badKey of ['__proto__', 'user.name', 'first name', 'a-b', 'constructor']) {
      expect(() => act(() => result.current.handleSort(badKey))).not.toThrow();
    }

    // Sort state stayed at the initial "none", prototype untouched, and each rejection warned.
    expect(result.current.sortState).toEqual({ key: '', direction: 'none' });
    expect(Object.getPrototypeOf({})).toBe(originalProto);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('exposes sortSkipped when an active sort exceeds the row cap', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const big = Array.from({ length: 100_001 }, (_, i) => ({ id: i, n: 100_001 - i }));
    const { result } = renderHook(() => useSort(big));

    expect(result.current.sortSkipped).toBe(false);
    act(() => result.current.handleSort('n'));

    expect(result.current.sortSkipped).toBe(true);
    // data is returned unsorted, first row unchanged
    expect(result.current.sortedData[0].id).toBe(0);
    warn.mockRestore();
  });


  // -- Prototype pollution via rowKey --

  it('does not follow __proto__ as rowKey', () => {
    expect(() =>
      render(
        <Table<TestItem>
          columns={TEST_COLUMNS}
          data={TEST_DATA}
          rowKey={"__proto__" as keyof TestItem & string}
          isSelectable
        />
      )
    ).not.toThrow();
  });

  // -- className injection --

  it('sanitises dangerous className values', () => {
    const injectedColumns = [
      {
        key: 'col-name',
        path: 'name',
        label: 'Name',
        sortable: false,
        className: '"><script>alert(1)</script>',
      },
    ];

    render(
      <Table<TestItem>
        columns={injectedColumns as ColumnDef<TestItem>[]}
        data={[TEST_DATA[0]]}
        rowKey="id"
      />
    );

    expect(document.querySelector('script')).toBeNull();
  });
});

// --------------------------------
// STRESS TESTS
// --------------------------------

describe('Stress Tests', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  // -- Large dataset rendering --

  it('renders 10,000 rows with pagination without timeout', async () => {
    const bigData: TestItem[] = Array.from({ length: 10_000 }, (_, i) => ({
      id: i + 1,
      name: `User ${i + 1}`,
      age: 20 + (i % 40),
      email: `user${i + 1}@test.com`,
      city: 'City',
    }));

    const start = performance.now();
    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        data={bigData}
        rowKey="id"
        pageSize={100}
      />
    );
    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(3000);
    // The pagination component renders totalItems as a plain number (no thousands separator)
    expect(screen.getByText((content) => content.startsWith('Showing 1') && content.endsWith('100 of 10000 results'))).toBeInTheDocument();
  });

  it('renders 1,000 rows without pagination without timeout', () => {
    const data1k: TestItem[] = Array.from({ length: 1_000 }, (_, i) => ({
      id: i + 1,
      name: `User ${i + 1}`,
      age: 25,
      email: `u${i + 1}@test.com`,
      city: 'X',
    }));

    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        data={data1k}
        rowKey="id"
      />
    );

    const rows = screen.getAllByRole('row');
    // 1 header + 1000 data rows
    expect(rows.length).toBe(1001);
  });

  // -- Sort performance --

  it('sorts 10,000 rows in under 2 s', async () => {
    const bigData: TestItem[] = Array.from({ length: 10_000 }, (_, i) => ({
      id: i + 1,
      name: `Name${String(10_000 - i).padStart(5, '0')}`,
      age: 20,
      email: `u@u.com`,
      city: 'X',
    }));

    const user = userEvent.setup();
    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        data={bigData}
        rowKey="id"
        pageSize={100}
      />
    );

    const start = performance.now();
    await user.click(screen.getByLabelText('Sort by Name'));
    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(2000);
  });

  // -- Search performance --

  it('searches across 10,000 rows in under 1 s', async () => {
    const bigData: TestItem[] = Array.from({ length: 10_000 }, (_, i) => ({
      id: i + 1,
      name: `UserName${i}`,
      age: 25,
      email: `u${i}@test.com`,
      city: 'SomeCity',
    }));

    const user = userEvent.setup();
    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        data={bigData}
        rowKey="id"
        isSearchable
        pageSize={20}
      />
    );

    const input = screen.getByLabelText('Search table data');
    const start = performance.now();
    await user.type(input, 'UserName99');
    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(1000);
  });

  // -- Pagination edge cases --

  it('handles pageSize larger than dataset gracefully', () => {
    const fiveItems: TestItem[] = TEST_DATA.slice(0, 5);
    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        data={fiveItems}
        rowKey="id"
        pageSize={1000}
      />
    );
    expect(screen.getByText(/Showing 1-5 of 5 results/)).toBeInTheDocument();
  });

  it('handles pageSize=1 correctly', async () => {
    const user = userEvent.setup();
    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        data={TEST_DATA}
        rowKey="id"
        pageSize={1}
      />
    );
    // Only 1 row shown; 5 total pages
    expect(screen.getByText(/Showing 1-1 of 5 results/)).toBeInTheDocument();
    expect(screen.getByLabelText('Page 5')).toBeInTheDocument();
    const rows = screen.getAllByRole('row');
    // 1 header + 1 data row
    expect(rows).toHaveLength(2);
  });

  it('goToPage beyond totalPages clamps to last page', async () => {
    const user = userEvent.setup();
    const fiftyItems: TestItem[] = Array.from({ length: 50 }, (_, i) => ({
      id: i + 1,
      name: `U${i + 1}`,
      age: 20,
      email: `u@u.com`,
      city: 'X',
    }));

    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        data={fiftyItems}
        rowKey="id"
        pageSize={10}
      />
    );

    // Click last page button (page 5) to get to last page, then check next is disabled
    await user.click(screen.getByLabelText('Page 5'));
    expect(screen.getByText(/Showing 41-50 of 50 results/)).toBeInTheDocument();
    // Next should be disabled on last page
    expect(screen.getByLabelText('Next page')).toBeDisabled();
  });

  // -- Concurrent fetch --

  it('cancels in-flight fetch when url prop changes', async () => {
    const firstData: TestItem[] = [{ id: 1, name: 'First', age: 1, email: 'f@f.com', city: 'A' }];
    const secondData: TestItem[] = [{ id: 2, name: 'Second', age: 2, email: 's@s.com', city: 'B' }];

    let resolveFirst!: (v: string) => void;
    const firstBody = JSON.stringify(firstData);
    const secondBody = JSON.stringify(secondData);

    global.fetch = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<Response>((res) => {
            // First fetch is slow
            setTimeout(() =>
              res({
                ok: true,
                status: 200,
                headers: { get: () => 'application/json' },
                text: () => Promise.resolve(firstBody),
              } as unknown as Response),
            500
            );
          })
      )
      .mockImplementationOnce(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          text: () => Promise.resolve(secondBody),
        } as unknown as Response)
      );

    const { rerender } = render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        url="https://api.example.com/first"
        rowKey="id"
      />
    );

    // Immediately change the URL before the first fetch resolves
    rerender(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        url="https://api.example.com/second"
        rowKey="id"
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Second')).toBeInTheDocument();
    });
    expect(screen.queryByText('First')).not.toBeInTheDocument();
  });

  // -- Selection with large data --

  it('select-all 1,000 rows completes without timeout', async () => {
    const data1k: TestItem[] = Array.from({ length: 1_000 }, (_, i) => ({
      id: i + 1,
      name: `User ${i + 1}`,
      age: 25,
      email: `u${i + 1}@t.com`,
      city: 'X',
    }));

    const onSelectionChange = vi.fn();
    const user = userEvent.setup();

    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        data={data1k}
        rowKey="id"
        isSelectable
        onSelectionChange={onSelectionChange}
        pageSize={1000}
      />
    );

    const start = performance.now();
    // Use fireEvent for performance-sensitive test to avoid userEvent overhead
    fireEvent.click(screen.getByLabelText('Select all rows'));
    const elapsed = performance.now() - start;

    const lastCall = onSelectionChange.mock.calls[onSelectionChange.mock.calls.length - 1];
    expect(lastCall[0]).toHaveLength(1000);
    // Allow up to 5 s - the spec says "without timeout", not strict 1 s
    expect(elapsed).toBeLessThan(5000);
  });

  // -- Memory / unmount --

  it('does not call setState after unmount', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    // Use a deferred promise so we can control when text() resolves
    let resolveBody: ((text: string) => void) | undefined;
    const bodyPromise = new Promise<string>((res) => { resolveBody = res; });

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      text: () => bodyPromise,
    });

    const { unmount } = render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        url="https://api.example.com/delayed"
        rowKey="id"
      />
    );

    // Let the fetch call happen (fetch is mocked as resolved so it fires in next microtask)
    await Promise.resolve();

    // Unmount before text() resolves
    unmount();

    // Now resolve the body
    resolveBody!(JSON.stringify(TEST_DATA));
    await Promise.resolve();
    await Promise.resolve();

    expect(consoleSpy).not.toHaveBeenCalledWith(
      expect.stringContaining('state update on an unmounted component')
    );
  });
});

// --------------------------------
// ROBUSTNESS
// --------------------------------

describe('Robustness', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders when columns array is empty', () => {
    expect(() =>
      render(
        <Table<TestItem>
          columns={[]}
          data={TEST_DATA}
          rowKey="id"
        />
      )
    ).not.toThrow();
    // Should still render the container without crashing
    expect(screen.getByRole('grid')).toBeInTheDocument();
  });

  it('renders when data contains duplicate rowKey values', () => {
    const dupData: TestItem[] = [
      { id: 1, name: 'Alice', age: 30, email: 'a@a.com', city: 'NY' },
      { id: 1, name: 'Bob',   age: 25, email: 'b@b.com', city: 'LA' },
    ];
    expect(() =>
      render(
        <Table<TestItem>
          columns={TEST_COLUMNS}
          data={dupData}
          rowKey="id"
        />
      )
    ).not.toThrow();
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
  });

  it('handles undefined rowKey field gracefully', () => {
    // Items missing the rowKey field - should fall back to index
    const noIdData = [
      { name: 'X', age: 1, email: 'x@x.com', city: 'X' },
      { name: 'Y', age: 2, email: 'y@y.com', city: 'Y' },
    ] as unknown as TestItem[];

    expect(() =>
      render(
        <Table<TestItem>
          columns={TEST_COLUMNS}
          data={noIdData}
          rowKey="id"
        />
      )
    ).not.toThrow();
    // Use getAllByText since the same value may appear in multiple cells
    expect(screen.getAllByText('X').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Y').length).toBeGreaterThan(0);
  });

  it('column formatter receiving null value does not throw', () => {
    const nullFormatterColumns: ColumnDef<TestItem>[] = [
      {
        key: 'col-name',
        path: 'name',
        label: 'Name',
        sortable: false,
        formatter: () => null,
      },
    ];

    expect(() =>
      render(
        <Table<TestItem>
          columns={nullFormatterColumns}
          data={[TEST_DATA[0]]}
          rowKey="id"
        />
      )
    ).not.toThrow();
  });

  it('columns prop change syncs visible columns', () => {
    const initialColumns: ColumnDef<TestItem>[] = [
      { key: 'col-name', path: 'name', label: 'Name', sortable: false },
    ];
    const updatedColumns: ColumnDef<TestItem>[] = [
      { key: 'col-age', path: 'age', label: 'Age', sortable: false },
    ];

    const { rerender } = render(
      <Table<TestItem>
        columns={initialColumns}
        data={TEST_DATA}
        rowKey="id"
      />
    );

    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.queryByText('Age')).not.toBeInTheDocument();

    rerender(
      <Table<TestItem>
        columns={updatedColumns}
        data={TEST_DATA}
        rowKey="id"
      />
    );

    expect(screen.getByText('Age')).toBeInTheDocument();
    expect(screen.queryByText('Name')).not.toBeInTheDocument();
  });

  it('search + sort + pagination combined', async () => {
    // 50 items; names alternate User-A/User-B; search for 'User-A' -> 25 results
    const mixedData: TestItem[] = Array.from({ length: 50 }, (_, i) => ({
      id: i + 1,
      name: i % 2 === 0 ? `User-A-${i}` : `User-B-${i}`,
      age: 20 + i,
      email: `u${i}@t.com`,
      city: 'X',
    }));

    const user = userEvent.setup();
    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        data={mixedData}
        rowKey="id"
        isSearchable
        pageSize={10}
      />
    );

    // Filter to User-A entries
    await user.type(screen.getByLabelText('Search table data'), 'User-A');

    // Sort ascending
    await user.click(screen.getByLabelText('Sort by Name'));

    // Navigate to page 2
    const page2 = screen.queryByLabelText('Page 2');
    if (page2) {
      await user.click(page2);
      expect(screen.getByText(/Showing 11-20 of 25 results/)).toBeInTheDocument();
    } else {
      // 25 results fit in 3 pages of 10; still assert data visible
      expect(screen.getByText(/Showing 1-10 of 25 results/)).toBeInTheDocument();
    }
  });

  it('onSort is called with correct direction on repeated clicks', async () => {
    const onSort = vi.fn();
    const user = userEvent.setup();
    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        data={TEST_DATA}
        rowKey="id"
        onSort={onSort}
      />
    );

    const sortBtn = screen.getByLabelText('Sort by Name');
    await user.click(sortBtn); // 1st click -> asc
    await user.click(sortBtn); // 2nd click -> desc
    await user.click(sortBtn); // 3rd click -> asc
    await user.click(sortBtn); // 4th click -> desc

    expect(onSort).toHaveBeenNthCalledWith(1, 'name', 'asc');
    expect(onSort).toHaveBeenNthCalledWith(2, 'name', 'desc');
    expect(onSort).toHaveBeenNthCalledWith(3, 'name', 'asc');
    expect(onSort).toHaveBeenNthCalledWith(4, 'name', 'desc');
  });

  it('emptyMessage ReactNode renders when URL returns empty array', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      text: () => Promise.resolve('[]'),
    });

    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        url="https://api.example.com/empty"
        rowKey="id"
        emptyMessage={<em>Empty!</em>}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Empty!')).toBeInTheDocument();
    });
  });

  it('errorMessage ReactNode renders on fetch failure', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('Network error'));

    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        url="https://api.example.com/fail"
        rowKey="id"
        errorMessage={<strong>Oops</strong>}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Oops')).toBeInTheDocument();
    });
  });
});

describe('Priority 2 developer experience features', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders expandable rows and toggles expanded content', async () => {
    const user = userEvent.setup();
    renderTable({
      expandable: {
        render: (row) => <div>Details for {row.name}</div>,
      },
    });

    expect(screen.queryByText('Details for Alice')).not.toBeInTheDocument();
    await user.click(screen.getByLabelText('Expand row 1'));
    expect(screen.getByText('Details for Alice')).toBeInTheDocument();
    expect(screen.getByLabelText('Collapse row 1')).toHaveAttribute('aria-expanded', 'true');
  });

  it('supports expandedByDefault for expandable rows', () => {
    renderTable({
      expandable: {
        expandedByDefault: true,
        render: (row) => <div>Default details for {row.name}</div>,
      },
    });

    expect(screen.getByText('Default details for Alice')).toBeInTheDocument();
    expect(screen.getByLabelText('Collapse row 1')).toHaveAttribute('aria-expanded', 'true');
  });

  it('resizes a column from the header handle and applies width to cells', () => {
    renderTable();

    const handle = screen.getByLabelText('Resize Name column');
    fireEvent.mouseDown(handle, { clientX: 100 });
    fireEvent.mouseMove(document, { clientX: 180 });
    fireEvent.mouseUp(document);

    const nameHeader = screen.getByRole('columnheader', { name: /Name/i });
    expect(nameHeader).toHaveStyle({ width: '80px' });

    const aliceCell = screen.getByText('Alice').closest('td');
    expect(aliceCell).toHaveStyle({ width: '80px' });
  });

  it('exports sanitized CSV from the current filtered and sorted dataset', async () => {
    const user = userEvent.setup();
    const createObjectURL = vi.fn(() => 'blob:table-csv');
    const revokeObjectURL = vi.fn();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const OriginalBlob = globalThis.Blob;
    const blobSpy = vi.fn();
    class MockBlob extends OriginalBlob {
      constructor(parts: BlobPart[], options?: BlobPropertyBag) {
        blobSpy(parts, options);
        super(parts, options);
      }
    }

    vi.stubGlobal('Blob', MockBlob);
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });

    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        data={[
          { id: 1, name: '=Alice', age: 30, email: 'alice@test.com', city: 'New York' },
          { id: 2, name: '+Bob', age: 25, email: 'bob@test.com', city: 'London' },
        ]}
        rowKey="id"
        searchValue="Bob"
        exportCsv
      />
    );

    await user.click(screen.getByLabelText('Export table data to CSV'));

    const csv = String(blobSpy.mock.calls[0][0][0]);
    expect(csv).toContain('Name,Age,Email,City');
    expect(csv).toContain("'+Bob,25,bob@test.com,London");
    expect(csv).not.toContain('Alice');
    expect(createObjectURL).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:table-csv');
    expect(clickSpy).toHaveBeenCalled();
  });

  // #16: OWASP CSV-injection policy. Never delete characters; prefix risky cells with '.
  it.each([
    ['negative integer', '-125', '-125'],
    ['negative decimal', '-3.5', '-3.5'],
    ['plain text', 'Alice', 'Alice'],
    ['leading =', '=1+1', "'=1+1"],
    ['leading +', '+Bob', "'+Bob"],
    ['leading - formula', '-1+1', "'-1+1"],
    ['leading @', '@SUM(A1)', "'@SUM(A1)"],
    ['tab-prefixed formula', '\t=cmd', "'\t=cmd"],
    ['space-prefixed formula', ' =1+1', "' =1+1"],
    ['CR-prefixed formula', '\r=cmd', "' =cmd"],
    ['CR-prefixed text (classified before newline normalization)', '\rhello', "' hello"],
    ['tab-prefixed text', '\thello', "'\thello"],
    ['fullwidth = (some locales treat it as a formula)', '＝1+1', "'＝1+1"],
    ['fullwidth +', '＋1', "'＋1"],
    ['fullwidth -', '－1', "'－1"],
    ['fullwidth @', '＠SUM(A1)', "'＠SUM(A1)"],
    ['comma is quoted', 'a,b', '"a,b"'],
    ['semicolon is quoted (semicolon-separator locales)', 'x;=1+1', '"x;=1+1"'],
    ['quote is escaped', 'say "hi"', '"say ""hi"""'],
    ['quoted formula', '=HYPERLINK("x")', '"\'=HYPERLINK(""x"")"'],
  ])('CSV export: %s', async (_label, input, expected) => {
    const user = userEvent.setup();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const OriginalBlob = globalThis.Blob;
    const blobSpy = vi.fn();
    class MockBlob extends OriginalBlob {
      constructor(parts: BlobPart[], options?: BlobPropertyBag) {
        blobSpy(parts, options);
        super(parts, options);
      }
    }
    vi.stubGlobal('Blob', MockBlob);
    vi.stubGlobal('URL', { ...URL, createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() });

    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        data={[{ id: 1, name: input, age: -7, email: 'e@test.com', city: 'X' }]}
        rowKey="id"
        exportCsv
      />
    );
    await user.click(screen.getByLabelText('Export table data to CSV'));

    const dataLine = String(blobSpy.mock.calls[0][0][0]).split('\r\n')[1];
    expect(dataLine).toBe(`${expected},-7,e@test.com,X`);
  });

  it('moves focus between grid cells with arrow keys', () => {
    renderTable();

    const nameHeader = screen.getByRole('columnheader', { name: /Name/i });
    const ageHeader = screen.getByRole('columnheader', { name: /Age/i });
    nameHeader.focus();
    fireEvent.keyDown(nameHeader, { key: 'ArrowRight' });

    expect(ageHeader).toHaveFocus();
  });

  it('traps focus inside the column visibility menu and closes with Escape', async () => {
    const user = userEvent.setup();
    renderTable({ isSearchable: true });

    await user.click(screen.getByLabelText('Toggle column visibility'));
    const menu = screen.getByRole('menu', { name: 'Column visibility' });
    const checkboxes = within(menu).getAllByRole('checkbox');

    await waitFor(() => expect(checkboxes[0]).toHaveFocus());
    fireEvent.keyDown(menu, { key: 'Tab', shiftKey: true });
    expect(checkboxes[checkboxes.length - 1]).toHaveFocus();

    fireEvent.keyDown(menu, { key: 'Tab' });
    expect(checkboxes[0]).toHaveFocus();

    fireEvent.keyDown(menu, { key: 'Escape' });
    expect(screen.getByLabelText('Toggle column visibility')).toHaveFocus();
    expect(screen.getByLabelText('Toggle column visibility')).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('Roving tabindex grid navigation — WCAG 2.5.8 (F2)', () => {
  const tabbableGridCells = (): HTMLElement[] =>
    [...screen.getAllByRole('columnheader'), ...screen.getAllByRole('gridcell')].filter(
      (el) => el.getAttribute('tabindex') === '0',
    );

  it('exposes exactly one tabbable cell; every other cell is tabindex="-1"', () => {
    renderTable({ isSelectable: true });

    const cells = [...screen.getAllByRole('columnheader'), ...screen.getAllByRole('gridcell')];
    expect(cells.length).toBeGreaterThan(3);
    cells.forEach((el) => {
      expect(['0', '-1']).toContain(el.getAttribute('tabindex'));
    });
    expect(tabbableGridCells()).toHaveLength(1);
  });

  it('the single tab stop starts on the first header cell', () => {
    renderTable();
    const [tabStop] = tabbableGridCells();
    expect(tabStop.getAttribute('data-rlt-row')).toBe('0');
    expect(tabStop.getAttribute('data-rlt-col')).toBe('0');
  });

  it('moves the tab stop to the cell reached by arrow navigation', () => {
    renderTable();
    const nameHeader = screen.getByRole('columnheader', { name: /Name/i });
    nameHeader.focus();
    fireEvent.keyDown(nameHeader, { key: 'ArrowRight' });

    const stops = tabbableGridCells();
    expect(stops).toHaveLength(1);
    expect(stops[0]).toBe(screen.getByRole('columnheader', { name: /Age/i }));
  });

  it('resets the tab stop to the first header when the page changes', async () => {
    const user = userEvent.setup();
    renderTable({ data: LARGE_DATA, pageSize: 10 });

    const firstHeader = screen.getAllByRole('columnheader')[0];
    firstHeader.focus();
    fireEvent.keyDown(firstHeader, { key: 'ArrowDown' });
    expect(tabbableGridCells()[0].getAttribute('data-rlt-row')).not.toBe('0');

    await user.click(screen.getByLabelText('Page 2'));
    const [tabStop] = tabbableGridCells();
    expect(tabStop.getAttribute('data-rlt-row')).toBe('0');
    expect(tabStop.getAttribute('data-rlt-col')).toBe('0');
  });
});

describe('Long search term is surfaced, not silently ignored (F7)', () => {
  it('renders a notice and keeps all rows when searchValue exceeds the cap', () => {
    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        data={TEST_DATA}
        rowKey="id"
        isSearchable
        searchValue={'x'.repeat(201)}
        onSearchChange={() => {}}
      />
    );

    expect(screen.getByText(/search term is too long/i)).toBeInTheDocument();
    // filtering skipped -> every row still present
    TEST_DATA.forEach((item) => {
      expect(screen.getByText(item.name)).toBeInTheDocument();
    });
  });

  it('shows no notice for a normal-length search term', () => {
    render(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        data={TEST_DATA}
        rowKey="id"
        isSearchable
        searchValue={'Alice'}
        onSearchChange={() => {}}
      />
    );
    expect(screen.queryByText(/search term is too long/i)).not.toBeInTheDocument();
  });
});

describe('Theming — no hardcoded backgrounds on control chrome (F4)', () => {
  const css = readFileSync('src/Table/table.css', 'utf8');

  it('defines a --rlt-control-bg custom property', () => {
    expect(css).toMatch(/--rlt-control-bg:\s*#fff;/);
  });

  it('control chrome reads --rlt-control-bg instead of a bare #fff', () => {
    // grab each rule block for the four control selectors and assert the
    // background is the token, not a literal colour
    for (const selector of [
      '.rlt-controller-list',
      '.rlt-pagination-btn',
      '.rlt-export-btn',
      '.rlt-expand-btn',
    ]) {
      const block = css.slice(css.indexOf(selector + ' {'));
      const rule = block.slice(0, block.indexOf('}'));
      expect(rule, `${selector} background`).toMatch(
        /background:\s*var\(--rlt-control-bg/,
      );
      expect(rule, `${selector} should not hardcode #fff`).not.toMatch(
        /background:\s*#fff;/,
      );
    }
  });
});

describe('Target size — WCAG 2.5.8 (F6)', () => {
  const readCss = (): string => readFileSync('src/Table/table.css', 'utf8');
  const ruleFor = (css: string, selector: string): string => {
    const block = css.slice(css.indexOf(selector));
    return block.slice(0, block.indexOf('}'));
  };

  it('row-select checkboxes are at least 24px via --rlt-checkbox-size', () => {
    const css = readCss();
    expect(css).toMatch(/--rlt-checkbox-size:\s*24px;/);
    const rule = ruleFor(css, '.rlt-select-cell input[type="checkbox"]');
    expect(rule).toMatch(/width:\s*var\(--rlt-checkbox-size,\s*24px\)/);
    expect(rule).toMatch(/height:\s*var\(--rlt-checkbox-size,\s*24px\)/);
    expect(rule).not.toMatch(/width:\s*16px/);
  });

  it('.rlt-pagination has a horizontal inset via --rlt-pagination-padding', () => {
    const rule = ruleFor(readCss(), '.rlt-pagination {');
    expect(rule).toMatch(/padding:\s*var\(--rlt-pagination-padding,\s*12px 16px\)/);
    expect(rule).not.toMatch(/padding:\s*12px 0;/);
  });
});

// --------------------------------
// REMOTE FETCH INVARIANTS (#14)
// --------------------------------

describe('Remote fetch invariants (#14)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  const JSON_HEADERS = {
    get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null),
  };

  /** fetch mock that never resolves and records each call's AbortSignal. */
  function mockPendingFetch(): AbortSignal[] {
    const signals: AbortSignal[] = [];
    global.fetch = vi.fn().mockImplementation(
      (_url: string, opts?: RequestInit) =>
        new Promise(() => {
          if (opts?.signal) signals.push(opts.signal);
        })
    );
    return signals;
  }

  // -- [4] abort on cleanup + timeout covers the body --

  it('aborts the in-flight request on unmount', async () => {
    const signals = mockPendingFetch();
    const { unmount } = render(
      <Table<TestItem> columns={TEST_COLUMNS} url="https://api.example.com/a" rowKey="id" />
    );
    await waitFor(() => expect(signals).toHaveLength(1));
    expect(signals[0].aborted).toBe(false);
    unmount();
    expect(signals[0].aborted).toBe(true);
  });

  it('aborts the previous request when url changes', async () => {
    const signals = mockPendingFetch();
    const { rerender } = render(
      <Table<TestItem> columns={TEST_COLUMNS} url="https://api.example.com/a" rowKey="id" />
    );
    await waitFor(() => expect(signals).toHaveLength(1));
    rerender(
      <Table<TestItem> columns={TEST_COLUMNS} url="https://api.example.com/b" rowKey="id" />
    );
    await waitFor(() => expect(signals).toHaveLength(2));
    expect(signals[0].aborted).toBe(true);
    expect(signals[1].aborted).toBe(false);
  });

  it('times out when headers arrive but the body stalls', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      headers: JSON_HEADERS,
      text: () => new Promise<string>(() => {}), // body never arrives
    });

    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(
      <Table<TestItem> columns={TEST_COLUMNS} url="https://api.example.com/stall" rowKey="id" />
    );
    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    await act(async () => {
      await Promise.resolve();
    });

    vi.advanceTimersByTime(31_000);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Request timed out');
    }, { timeout: 5_000 });
  }, 10_000);

  // -- [5] 10 MB cap counted in bytes, enforced while streaming --

  const CAP = 10_000_000;

  /** Response mock whose body is streamed through a reader in fixed-size chunks. */
  function mockStreamedFetch(
    bytes: Uint8Array,
    opts: { chunkSize?: number; contentLength?: string } = {}
  ): {
    reads: () => number;
    text: ReturnType<typeof vi.fn>;
    cancel: ReturnType<typeof vi.fn>;
    signals: AbortSignal[];
  } {
    const chunkSize = opts.chunkSize ?? 1_000_000;
    let offset = 0;
    let readCount = 0;
    const signals: AbortSignal[] = [];
    const text = vi.fn(() => Promise.resolve(new TextDecoder().decode(bytes)));
    const cancel = vi.fn(() => Promise.resolve());
    global.fetch = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      if (init?.signal) signals.push(init.signal);
      return Promise.resolve({
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: {
          get: (name: string) => {
            const n = name.toLowerCase();
            if (n === 'content-type') return 'application/json';
            if (n === 'content-length') return opts.contentLength ?? null;
            return null;
          },
        },
        text,
        body: {
          getReader: () => ({
            read: () => {
              readCount++;
              if (offset >= bytes.length) return Promise.resolve({ done: true, value: undefined });
              const value = bytes.subarray(offset, offset + chunkSize);
              offset += chunkSize;
              return Promise.resolve({ done: false, value });
            },
            cancel,
            releaseLock: () => {},
          }),
        },
      });
    });
    return { reads: () => readCount, text, cancel, signals };
  }

  /** A one-row JSON array whose name is `count` euro signs (3 bytes each in UTF-8). */
  function euroRow(count: number): string {
    return `[{"id":1,"name":"${'€'.repeat(count)}","age":1,"email":"e","city":"c"}]`;
  }

  it('rejects before reading the body when Content-Length exceeds the cap', async () => {
    const m = mockStreamedFetch(new TextEncoder().encode('[]'), { contentLength: String(CAP + 1) });
    render(<Table<TestItem> columns={TEST_COLUMNS} url="https://api.example.com/cl" rowKey="id" />);
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Response too large');
    });
    expect(m.reads()).toBe(0);
    expect(m.text).not.toHaveBeenCalled();
    expect(m.signals[0].aborted).toBe(true);
  });

  it('aborts a streamed body once it crosses the byte cap (multi-byte chars)', async () => {
    // ~3.4M characters but ~10.2M UTF-8 bytes: under the cap in UTF-16 units, over it in bytes.
    const body = euroRow(3_400_000);
    expect(body.length).toBeLessThan(CAP);
    const bytes = new TextEncoder().encode(body);
    expect(bytes.length).toBeGreaterThan(CAP);

    const m = mockStreamedFetch(bytes);
    render(<Table<TestItem> columns={TEST_COLUMNS} url="https://api.example.com/big" rowKey="id" />);
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Response too large');
    });
    // 11 chunks of 1 MB: the 11th crosses the cap, so the reader stops there (no final done read).
    expect(m.reads()).toBe(11);
    expect(m.cancel).toHaveBeenCalledTimes(1);
    expect(m.text).not.toHaveBeenCalled();
    expect(m.signals[0].aborted).toBe(true);
  }, 30_000);

  it('accepts a streamed body just under the byte cap', async () => {
    const body = euroRow(3_333_300);
    const bytes = new TextEncoder().encode(body);
    expect(bytes.length).toBeLessThanOrEqual(CAP);
    expect(bytes.length).toBeGreaterThan(CAP - 1_000);

    // Odd chunk size so chunk boundaries split multi-byte characters.
    mockStreamedFetch(bytes, { chunkSize: 999_999 });
    render(<Table<TestItem> columns={TEST_COLUMNS} url="https://api.example.com/ok" rowKey="id" />);
    await waitFor(() => {
      expect(screen.getByRole('grid')).toBeInTheDocument();
    }, { timeout: 20_000 });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    const cell = screen.getAllByRole('gridcell').find((c) => c.textContent?.startsWith('€'));
    expect(cell?.textContent).toBe('€'.repeat(3_333_300));
  }, 30_000);

  it('counts bytes, not characters, when falling back to response.text()', async () => {
    const body = euroRow(3_400_000);
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      headers: JSON_HEADERS,
      text: () => Promise.resolve(body),
    });
    render(<Table<TestItem> columns={TEST_COLUMNS} url="https://api.example.com/text" rowKey="id" />);
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Response too large');
    }, { timeout: 20_000 });
  }, 30_000);

  /** A one-row JSON array padded with ASCII to exactly `bytes` UTF-8 bytes. */
  function rowOfBytes(bytes: number): Uint8Array {
    const head = '[{"id":1,"name":"';
    const tail = '","age":1,"email":"e","city":"c"}]';
    return new TextEncoder().encode(head + 'a'.repeat(bytes - head.length - tail.length) + tail);
  }

  it('accepts a body of exactly 10,000,000 bytes', async () => {
    const bytes = rowOfBytes(CAP);
    expect(bytes.length).toBe(CAP);
    const m = mockStreamedFetch(bytes);
    render(<Table<TestItem> columns={TEST_COLUMNS} url="https://api.example.com/eq" rowKey="id" />);
    await waitFor(() => {
      expect(screen.getByRole('grid')).toBeInTheDocument();
    }, { timeout: 20_000 });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(m.cancel).not.toHaveBeenCalled();
  }, 30_000);

  it('rejects a body of 10,000,001 bytes', async () => {
    const bytes = rowOfBytes(CAP + 1);
    expect(bytes.length).toBe(CAP + 1);
    const m = mockStreamedFetch(bytes);
    render(<Table<TestItem> columns={TEST_COLUMNS} url="https://api.example.com/over" rowKey="id" />);
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Response too large');
    }, { timeout: 20_000 });
    expect(m.cancel).toHaveBeenCalledTimes(1);
  }, 30_000);

  it('times out when a streamed reader.read() stalls', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      headers: JSON_HEADERS,
      text: () => Promise.resolve('[]'),
      body: {
        getReader: () => ({
          read: () => new Promise(() => {}), // ignores the abort signal
          cancel: () => Promise.resolve(),
          releaseLock: () => {},
        }),
      },
    });

    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(
      <Table<TestItem> columns={TEST_COLUMNS} url="https://api.example.com/stall-stream" rowKey="id" />
    );
    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    await act(async () => {
      await Promise.resolve();
    });

    vi.advanceTimersByTime(31_000);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Request timed out');
    }, { timeout: 5_000 });
  }, 10_000);

  it('aborts an error response so its unread body stops downloading', async () => {
    const signals: AbortSignal[] = [];
    global.fetch = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      if (init?.signal) signals.push(init.signal);
      return Promise.resolve({
        ok: false,
        status: 500,
        statusText: 'Server Error',
        headers: JSON_HEADERS,
        text: () => new Promise<string>(() => {}),
      });
    });
    render(<Table<TestItem> columns={TEST_COLUMNS} url="https://api.example.com/500" rowKey="id" />);
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('HTTP 500');
    });
    expect(signals[0].aborted).toBe(true);
  });

  // -- stale requests must never write state --

  function okResponse(rows: unknown) {
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      headers: JSON_HEADERS,
      text: () => Promise.resolve(JSON.stringify(rows)),
    };
  }

  /**
   * fetch mock settled by hand. With `rejectOnAbort`, aborting rejects with AbortError
   * (like a real fetch); without it, only the effect's cancelled guard can stop the call.
   */
  function mockControlledFetch(rejectOnAbort: boolean) {
    const calls: { signal?: AbortSignal; resolve: (rows: unknown) => void; reject: (e: unknown) => void }[] = [];
    global.fetch = vi.fn().mockImplementation(
      (_url: string, init?: RequestInit) =>
        new Promise((resolve, reject) => {
          calls.push({ signal: init?.signal ?? undefined, resolve: (rows) => resolve(okResponse(rows)), reject });
          if (rejectOnAbort) {
            init?.signal?.addEventListener('abort', () =>
              reject(new DOMException('The operation was aborted.', 'AbortError'))
            );
          }
        })
    );
    return calls;
  }

  const oneRow = (name: string) => [{ id: 1, name, age: 1, email: 'e', city: 'c' }];

  async function flush() {
    await act(async () => {
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
  }

  it('ignores a stale success whose body was read just before the url was removed', async () => {
    // Remove the url (effect cleanup) from inside JSON.parse: after the body read finished,
    // before the success write. Only the cancelled guard can stop that write, and with no
    // url nothing overwrites it.
    const firstBody = JSON.stringify(oneRow('First'));
    global.fetch = vi.fn().mockResolvedValue({
      ok: true, status: 200, statusText: 'OK', headers: JSON_HEADERS, text: () => Promise.resolve(firstBody),
    });
    let removeUrl: () => void = () => {};
    const realParse = JSON.parse;
    vi.spyOn(JSON, 'parse').mockImplementation((text: string, reviver?: Parameters<typeof JSON.parse>[1]) => {
      if (text === firstBody) removeUrl();
      return realParse(text, reviver);
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { rerender } = render(
      <Table<TestItem> columns={TEST_COLUMNS} url="https://api.example.com/a" rowKey="id" emptyMessage="Nothing" />
    );
    removeUrl = () => {
      removeUrl = () => {};
      rerender(<Table<TestItem> columns={TEST_COLUMNS} rowKey="id" emptyMessage="Nothing" />);
    };
    await waitFor(() => expect(JSON.parse).toHaveBeenCalledWith(firstBody));
    await flush();
    expect(screen.queryByText('First')).not.toBeInTheDocument();
    expect(screen.getByText('Nothing')).toBeInTheDocument();
  });

  it('ignores a stale failure that settles after the url changed', async () => {
    const calls = mockControlledFetch(false);
    const { rerender } = render(
      <Table<TestItem> columns={TEST_COLUMNS} url="https://api.example.com/a" rowKey="id" />
    );
    await waitFor(() => expect(calls).toHaveLength(1));
    rerender(<Table<TestItem> columns={TEST_COLUMNS} url="https://api.example.com/b" rowKey="id" />);
    await waitFor(() => expect(calls).toHaveLength(2));

    calls[1].resolve(oneRow('Second'));
    await waitFor(() => expect(screen.getByText('Second')).toBeInTheDocument());

    calls[0].reject(new Error('late failure'));
    await flush();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('Second')).toBeInTheDocument();
  });

  it('ignores the abort rejection of the replaced request while the new one loads', async () => {
    const calls = mockControlledFetch(true);
    const { rerender } = render(
      <Table<TestItem> columns={TEST_COLUMNS} url="https://api.example.com/a" rowKey="id" />
    );
    await waitFor(() => expect(calls).toHaveLength(1));
    rerender(<Table<TestItem> columns={TEST_COLUMNS} url="https://api.example.com/b" rowKey="id" />);
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[0].signal?.aborted).toBe(true);
    await flush();
    // Call 0 rejected with AbortError; it must not show "timed out" or end the new loading state.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();

    calls[1].resolve(oneRow('Second'));
    await waitFor(() => expect(screen.getByText('Second')).toBeInTheDocument());
  });

  // -- [19] local data replaces a failed or in-flight URL fetch --

  it('shows local data after a failed URL fetch', async () => {
    mockFetchError('Network error');
    const { rerender } = render(
      <Table<TestItem> columns={TEST_COLUMNS} url="https://api.example.com/fail" rowKey="id" />
    );
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());

    rerender(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        url="https://api.example.com/fail"
        data={TEST_DATA}
        rowKey="id"
      />
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('Alice')).toBeInTheDocument();
  });

  it('shows local data and aborts when data replaces an in-flight URL fetch', async () => {
    const signals = mockPendingFetch();
    const { rerender } = render(
      <Table<TestItem> columns={TEST_COLUMNS} url="https://api.example.com/slow" rowKey="id" />
    );
    await waitFor(() => expect(signals).toHaveLength(1));
    expect(screen.getByRole('status')).toBeInTheDocument();

    rerender(
      <Table<TestItem>
        columns={TEST_COLUMNS}
        url="https://api.example.com/slow"
        data={TEST_DATA}
        rowKey="id"
      />
    );
    expect(signals[0].aborted).toBe(true);
    expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
    expect(screen.getByText('Alice')).toBeInTheDocument();
  });
});

// --------------------------------
// #15 - SORT-KEY, ROW-KEY, CLASSNAME INVARIANTS
// --------------------------------

describe('Invariants (#15)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  type Loose = Record<string, unknown>;

  // [6] A controlled sortState bypasses handleSort, so sortedData must validate the key too.
  it('[6] controlled sortState with a denylisted key returns data unsorted', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const rows: Loose[] = [{ constructor: 'b' }, { constructor: 'a' }];
    const { result } = renderHook(() =>
      useSort(rows, undefined, { key: 'constructor', direction: 'asc' }),
    );
    expect(result.current.sortedData).toBe(rows);
    expect(warn).toHaveBeenCalled();
  });

  it('[6] controlled sortState with a non-word key returns data unsorted', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const rows: Loose[] = [{ 'a-b': 2 }, { 'a-b': 1 }];
    const { result } = renderHook(() => useSort(rows, undefined, { key: 'a-b', direction: 'asc' }));
    expect(result.current.sortedData).toBe(rows);
    expect(warn).toHaveBeenCalled();
  });

  it('[6] sorting reads own properties only (inherited values are treated as missing)', () => {
    const own = { id: 1, rank: 'z' };
    const inherited = Object.assign(Object.create({ rank: 'a' }) as Loose, { id: 2 });
    const { result } = renderHook(() =>
      useSort<Loose>([own, inherited], undefined, { key: 'rank', direction: 'asc' }),
    );
    // Inherited 'a' would sort first; own-only reads make it missing, so it sorts last.
    expect(result.current.sortedData.map((r) => r.id)).toEqual([1, 2]);
  });

  // [7] One own-property, primitive-only, length-checked row-key extractor everywhere.
  const SEL_COLUMNS: ColumnDef<Loose>[] = [{ key: 'c-name', path: 'name', label: 'Name' }];

  it('[7] Table row keys ignore inherited rowKey values', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    const proto = { id: 'x' };
    const a = Object.assign(Object.create(proto) as Loose, { name: 'A' });
    const b = Object.assign(Object.create(proto) as Loose, { name: 'B' });
    render(
      <Table<Loose> columns={SEL_COLUMNS} data={[a, b]} rowKey="id" isSelectable onSelectionChange={onSelectionChange} />,
    );
    expect(screen.queryByLabelText('Select row x')).toBeNull();
    await user.click(screen.getByLabelText('Select row 0'));
    expect(onSelectionChange).toHaveBeenLastCalledWith([a]);
  });

  it('[7] non-primitive rowKey values fall back to the index', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    const a: Loose = { id: { n: 1 }, name: 'A' };
    const b: Loose = { id: { n: 2 }, name: 'B' };
    render(
      <Table<Loose> columns={SEL_COLUMNS} data={[a, b]} rowKey="id" isSelectable onSelectionChange={onSelectionChange} />,
    );
    await user.click(screen.getByLabelText('Select row 0'));
    expect(onSelectionChange).toHaveBeenLastCalledWith([a]);
  });

  it('[7] null rowKey values fall back to the index in Table and useSelection alike', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    const a: Loose = { id: null, name: 'A' };
    const b: Loose = { id: null, name: 'B' };
    render(
      <Table<Loose> columns={SEL_COLUMNS} data={[a, b]} rowKey="id" isSelectable onSelectionChange={onSelectionChange} />,
    );
    await user.click(screen.getByLabelText('Select row 0'));
    expect(onSelectionChange).toHaveBeenLastCalledWith([a]);
  });

  it('[7] rowKey values longer than 512 characters fall back to the index (select-all still works)', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    const a: Loose = { id: `${'k'.repeat(600)}1`, name: 'A' };
    const b: Loose = { id: `${'k'.repeat(600)}2`, name: 'B' };
    render(
      <Table<Loose> columns={SEL_COLUMNS} data={[a, b]} rowKey="id" isSelectable onSelectionChange={onSelectionChange} />,
    );
    expect(screen.getByLabelText('Select row 0')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Select all rows'));
    expect(onSelectionChange).toHaveBeenLastCalledWith([a, b]);
  });

  it('[7] useSelection keys ignore inherited and non-primitive values', () => {
    const inherited = Object.create({ id: 7 }) as Loose;
    const objectKey: Loose = { id: { n: 1 } };
    const onSelectionChange = vi.fn();
    const { result } = renderHook(() => useSelection<Loose>([inherited, objectKey], 'id', onSelectionChange));
    act(() => result.current.handleSelect('1')); // standalone hook keeps the 2.x String(index) fallback
    expect(onSelectionChange).toHaveBeenLastCalledWith([objectKey]);
    expect(result.current.selectedRows).toEqual([objectKey]);
  });

  // Codex #15 review: fallback keys must never collide with real keys.
  it('[7] a fallback row never shares a key with a real "0" id', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const a: Loose = { id: 'x'.repeat(513), name: 'A' };
    const b: Loose = { id: '0', name: 'B' };
    render(
      <Table<Loose> columns={SEL_COLUMNS} data={[a, b]} rowKey="id" isSelectable onSelectionChange={onSelectionChange} />,
    );
    // Both rows read "row 0" to a screen reader (index 0 and id "0"), but they are distinct rows.
    const boxes = screen.getAllByLabelText('Select row 0');
    expect(boxes).toHaveLength(2);
    await user.click(boxes[1]);
    expect(onSelectionChange).toHaveBeenLastCalledWith([b]);
    expect(boxes[0]).not.toBeChecked();
    const dupKeyWarnings = errorSpy.mock.calls.filter((c) => String(c[0]).includes('same key'));
    expect(dupKeyWarnings).toHaveLength(0);
    errorSpy.mockRestore();
  });

  it('[7] in Table, a real key starting with NUL is treated as unusable', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    const a: Loose = { id: '\u0000row:1', name: 'A' };
    const b: Loose = { id: null, name: 'B' }; // fallback key for index 1 is "\u0000row:1"
    render(
      <Table<Loose> columns={SEL_COLUMNS} data={[a, b]} rowKey="id" isSelectable onSelectionChange={onSelectionChange} />,
    );
    await user.click(screen.getByLabelText('Select row 1'));
    expect(onSelectionChange).toHaveBeenLastCalledWith([b]);
    expect(screen.getByLabelText('Select row 0')).not.toBeChecked();
  });

  it('[7] standalone controlled useSelection matches NUL-prefixed ids by key, as in 2.2.x', () => {
    const onSelectionChange = vi.fn();
    const row: Loose = { id: '\u0000x', name: 'A' };
    const copy: Loose = { id: '\u0000x', name: 'A' }; // a different object with the same id
    const { result } = renderHook(() => useSelection<Loose>([row], 'id', onSelectionChange, [copy]));
    expect(result.current.selectedRows).toEqual([row]);
    expect(result.current.isAllSelected).toBe(true);
  });

  it('[7] standalone useSelection selects a row without the property by String(index)', () => {
    const onSelectionChange = vi.fn();
    const a = { name: 'A' } as Loose; // no id property at all (2.2.x contract)
    const b: Loose = { id: 'b', name: 'B' };
    const { result } = renderHook(() => useSelection<Loose>([a, b], 'id', onSelectionChange));
    act(() => result.current.handleSelect('0'));
    expect(onSelectionChange).toHaveBeenLastCalledWith([a]);
  });

  it('[7] standalone useSelection keeps the 2.x String(index) fallback contract', () => {
    const onSelectionChange = vi.fn();
    const a: Loose = { id: null, name: 'A' };
    const b: Loose = { id: 'b', name: 'B' };
    const { result } = renderHook(() => useSelection<Loose>([a, b], 'id', onSelectionChange));
    act(() => result.current.handleSelect('0'));
    expect(onSelectionChange).toHaveBeenLastCalledWith([a]);
    expect(result.current.selectedRows).toEqual([a]);
  });

  it('[7] controlled selection keeps rows that use an index fallback', async () => {
    const user = userEvent.setup();
    const a: Loose = { id: null, name: 'A' };
    const b: Loose = { id: { n: 2 }, name: 'B' };
    const c: Loose = { id: 'c', name: 'C' };
    function Parent() {
      const [sel, setSel] = useState<Loose[]>([]);
      return (
        <Table<Loose>
          columns={SEL_COLUMNS}
          data={[a, b, c]}
          rowKey="id"
          isSelectable
          selectedRows={sel}
          onSelectionChange={setSel}
        />
      );
    }
    render(<Parent />);
    await user.click(screen.getByLabelText('Select all rows'));
    expect(screen.getByLabelText('Select row 0')).toBeChecked();
    expect(screen.getByLabelText('Select row 1')).toBeChecked();
    expect(screen.getByLabelText('Select row c')).toBeChecked();
    // A single click on a fallback row toggles it off (it was retained as selected).
    await user.click(screen.getByLabelText('Select row 0'));
    expect(screen.getByLabelText('Select row 0')).not.toBeChecked();
    expect(screen.getByLabelText('Select row 1')).toBeChecked();
  });

  it('[7] fallback keys on page 2 select the clicked row, not a page-1 row', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    const rows: Loose[] = [
      { id: null, name: 'A' },
      { id: null, name: 'B' },
      { id: null, name: 'C' },
    ];
    render(
      <Table<Loose>
        columns={SEL_COLUMNS}
        data={rows}
        rowKey="id"
        isSelectable
        pageSize={2}
        page={2}
        onSelectionChange={onSelectionChange}
      />,
    );
    await user.click(screen.getByLabelText('Select row 2'));
    expect(onSelectionChange).toHaveBeenLastCalledWith([rows[2]]);
    expect(screen.getByLabelText('Select row 2')).toBeChecked();
  });

  it('[7] a throwing rowKey getter falls back to the index', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    const a = { name: 'A' } as Loose;
    Object.defineProperty(a, 'id', { enumerable: true, get: () => { throw new Error('boom'); } });
    const b: Loose = { id: 'b', name: 'B' };
    render(
      <Table<Loose> columns={SEL_COLUMNS} data={[a, b]} rowKey="id" isSelectable onSelectionChange={onSelectionChange} />,
    );
    await user.click(screen.getByLabelText('Select row 0'));
    expect(onSelectionChange).toHaveBeenLastCalledWith([a]);
  });

  it('[7] expansion panel ids stay unique when a keyless row index equals a real id', async () => {
    const user = userEvent.setup();
    const rows: Loose[] = [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B' },
      { id: null, name: 'C' }, // index 2
      { id: '2', name: 'D' },
    ];
    render(
      <Table<Loose>
        columns={SEL_COLUMNS}
        data={rows}
        rowKey="id"
        pageSize={2}
        page={2}
        expandable={{ render: (r: Loose) => <span>detail {String(r.name)}</span> }}
      />,
    );
    const buttons = screen.getAllByRole('button', { name: /Expand row 2/ });
    expect(buttons).toHaveLength(2);
    await user.click(buttons[0]);
    await user.click(buttons[1]);
    const ids = buttons.map((b) => b.getAttribute('aria-controls'));
    expect(new Set(ids).size).toBe(2);
    for (const id of ids) {
      expect(id).not.toContain('\u0000');
      expect(document.getElementById(id as string)).not.toBeNull();
    }
  });

  // [52] A rejected column.className is not emitted at all.
  it('[52] a className that fails validation is not emitted on th or td', () => {
    const cols: ColumnDef<TestItem>[] = [
      { key: 'c-name', path: 'name', label: 'Name', className: 'bad;color:red' },
    ];
    render(<Table<TestItem> columns={cols} data={[TEST_DATA[0]]} rowKey="id" />);
    const th = screen.getByRole('columnheader', { name: /Name/ });
    const td = screen.getByRole('gridcell', { name: 'Alice' });
    expect(th.getAttribute('class') ?? '').toBe('');
    expect(td.getAttribute('class') ?? '').toBe('');
  });

  it('[52] a valid className keeps its current output exactly', () => {
    const cols: ColumnDef<TestItem>[] = [
      { key: 'c-name', path: 'name', label: 'Name', className: 'foo bar-baz' },
    ];
    render(<Table<TestItem> columns={cols} data={[TEST_DATA[0]]} rowKey="id" />);
    expect(screen.getByRole('columnheader', { name: /Name/ }).className).toBe('rlt-th-foo foo bar-baz');
    expect(screen.getByRole('gridcell', { name: 'Alice' }).className).toBe('rlt-td-foo foo bar-baz');
  });

  // [24] Non-number-coercible cells must not crash the comparator.
  it('[24] sorting symbol-valued and null-prototype cells does not throw', () => {
    const rows: Loose[] = [
      { id: 1, v: Symbol('b') },
      { id: 2, v: Object.create(null) },
      { id: 3, v: Symbol('a') },
      { id: 4, v: 5 },
    ];
    const { result } = renderHook(() => useSort<Loose>(rows));
    expect(() => act(() => result.current.handleSort('v'))).not.toThrow();
    expect(result.current.sortedData).toHaveLength(4);
  });

  it('[24] sorting converts a cell value once per comparison', () => {
    let calls = 0;
    // Numeric on odd conversions, throws on even ones: a second conversion in the same
    // comparison would throw.
    const flaky = {
      [Symbol.toPrimitive]: () => {
        calls++;
        if (calls % 2 === 0) throw new Error('second conversion');
        return 3;
      },
    };
    const { result } = renderHook(() => useSort<Loose>([{ id: 1, v: flaky }, { id: 2, v: 1 }]));
    expect(() => act(() => result.current.handleSort('v'))).not.toThrow();
    expect(result.current.sortedData.map((r) => r.id)).toEqual([2, 1]);
  });

  it('[24] sorting survives throwing conversions and getters', () => {
    const callable = Object.assign(() => 0, {
      [Symbol.toPrimitive]: () => {
        throw new Error('no primitive');
      },
    });
    const throwingGetter = { id: 9 } as Loose;
    Object.defineProperty(throwingGetter, 'v', { enumerable: true, get: () => { throw new Error('getter'); } });
    const rows: Loose[] = [{ id: 2, v: 1 }, { id: 3, v: callable }, throwingGetter, { id: 4, v: 0 }];
    const { result } = renderHook(() => useSort<Loose>(rows));
    expect(() => act(() => result.current.handleSort('v'))).not.toThrow();
    expect(result.current.sortedData).toHaveLength(4);
    // The throwing getter reads as missing, so that row sorts last.
    expect(result.current.sortedData[3]).toBe(throwingGetter);
  });
});

// --------------------------------
// #21 - PAGINATION NORMALIZATION, EMPTY FILTERED STATE, COMPARATOR ANTISYMMETRY
// --------------------------------

describe('Pagination, empty state and comparator (#21)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  // [21] The stored / controlled page follows the clamped page.
  it('[21] uncontrolled: clamping persists, so clearing the search does not jump back', async () => {
    const user = userEvent.setup();
    renderTable({ data: LARGE_DATA, pageSize: 10, isSearchable: true });

    await user.click(screen.getByLabelText('Page 5'));
    expect(screen.getByText(/Showing 41-50 of 50 results/)).toBeInTheDocument();

    const search = screen.getByLabelText('Search table data');
    await user.type(search, 'User 7');
    // "User 7" only: one page
    expect(screen.getByText(/Showing 1-1 of 1 results/)).toBeInTheDocument();

    await user.clear(search);
    expect(screen.getByText(/Showing 1-10 of 50 results/)).toBeInTheDocument();
  });

  it('[21] controlled: onPageChange reports the clamped page once per change', () => {
    const onPageChange = vi.fn();
    const { rerender } = renderTable({ data: LARGE_DATA, pageSize: 10, page: 5, onPageChange });
    expect(onPageChange).not.toHaveBeenCalled();

    // Data shrinks to 2 pages while the parent still says page 5.
    rerender(
      <Table<TestItem> columns={TEST_COLUMNS} data={LARGE_DATA.slice(0, 15)} rowKey="id" pageSize={10} page={5} onPageChange={onPageChange} />,
    );
    expect(onPageChange).toHaveBeenCalledTimes(1);
    expect(onPageChange).toHaveBeenLastCalledWith(2);

    // Parent ignores the callback; the row count changes (16) but the clamp is still 5 -> 2,
    // so the effect reruns and the guard must suppress a second call.
    rerender(
      <Table<TestItem> columns={TEST_COLUMNS} data={LARGE_DATA.slice(0, 16)} rowKey="id" pageSize={10} page={5} onPageChange={onPageChange} />,
    );
    expect(onPageChange).toHaveBeenCalledTimes(1);
  });

  it('[21] controlled: the clamp guard re-arms after the page becomes valid again', () => {
    const onPageChange = vi.fn();
    const props = { columns: TEST_COLUMNS, rowKey: 'id' as const, pageSize: 10, page: 5, onPageChange };
    const { rerender } = render(<Table<TestItem> {...props} data={LARGE_DATA.slice(0, 15)} />);
    expect(onPageChange.mock.calls).toEqual([[2]]);
    rerender(<Table<TestItem> {...props} data={LARGE_DATA} />); // page 5 valid again
    rerender(<Table<TestItem> {...props} data={LARGE_DATA.slice(0, 15)} />); // clamps again
    expect(onPageChange.mock.calls).toEqual([[2], [2]]);
  });

  it('[21] controlled: no clamp is reported while there are 0 rows', () => {
    const onPageChange = vi.fn();
    const props = { columns: TEST_COLUMNS, rowKey: 'id' as const, pageSize: 10, page: 3, onPageChange };
    const { rerender } = render(<Table<TestItem> {...props} data={[]} />);
    expect(onPageChange).not.toHaveBeenCalled();
    rerender(<Table<TestItem> {...props} data={LARGE_DATA} />); // the page from the URL survives
    expect(onPageChange).not.toHaveBeenCalled();
    expect(screen.getByText(/Showing 21-30 of 50 results/)).toBeInTheDocument();
  });

  it('[21] controlled: StrictMode reports a clamp once', () => {
    const onPageChange = vi.fn();
    render(
      <React.StrictMode>
        <Table<TestItem> columns={TEST_COLUMNS} data={LARGE_DATA.slice(0, 15)} rowKey="id" pageSize={10} page={5} onPageChange={onPageChange} />
      </React.StrictMode>,
    );
    expect(onPageChange.mock.calls).toEqual([[2]]);
  });

  it('[21] controlled: a handler added later still receives a pending clamp', () => {
    const onPageChange = vi.fn();
    const props = { columns: TEST_COLUMNS, rowKey: 'id' as const, pageSize: 10, page: 5, data: LARGE_DATA.slice(0, 15) };
    const { rerender } = render(<Table<TestItem> {...props} />);
    rerender(<Table<TestItem> {...props} onPageChange={onPageChange} />);
    expect(onPageChange.mock.calls).toEqual([[2]]);
  });

  it('[21] uncontrolled clamp is stored even after a controlled phase hit the same clamp', () => {
    function hookProps(rows: number, page: number | undefined) {
      return { data: LARGE_DATA.slice(0, rows), page };
    }
    const onPageChange = vi.fn();
    const { result, rerender } = renderHook(
      ({ data, page }: { data: TestItem[]; page: number | undefined }) => usePagination(data, 10, onPageChange, page),
      { initialProps: hookProps(50, undefined) },
    );
    act(() => result.current.goToPage(5));
    onPageChange.mockClear();
    rerender(hookProps(50, 5)); // controlled, page 5
    rerender(hookProps(15, 5)); // clamps 5 -> 2; the parent ignores it
    expect(onPageChange.mock.calls).toEqual([[2]]); // the controlled guard now holds "5:2"
    rerender(hookProps(15, undefined)); // back to uncontrolled with internal page 5
    expect(result.current.currentPage).toBe(2);
    rerender(hookProps(50, undefined)); // must not jump back to page 5
    expect(result.current.currentPage).toBe(2);
  });

  it('[21] controlled: a parent that follows onPageChange settles on the clamped page', () => {
    const onPage = vi.fn();
    function Wrapper({ rows }: { rows: TestItem[] }) {
      const [page, setPage] = useState(5);
      return (
        <Table<TestItem>
          columns={TEST_COLUMNS}
          data={rows}
          rowKey="id"
          pageSize={10}
          page={page}
          onPageChange={(p) => { onPage(p); setPage(p); }}
        />
      );
    }
    const { rerender } = render(<Wrapper rows={LARGE_DATA} />);
    rerender(<Wrapper rows={LARGE_DATA.slice(0, 15)} />);
    expect(onPage.mock.calls).toEqual([[2]]);
    rerender(<Wrapper rows={LARGE_DATA} />);
    expect(screen.getByText(/Showing 11-20 of 50 results/)).toBeInTheDocument();
  });

  // [22] page and pageSize are normalized to finite positive integers.
  it('[22] fractional pageSize is floored', () => {
    const { result } = renderHook(() => usePagination(LARGE_DATA, 10.5));
    expect(result.current.totalPages).toBe(5);
    expect(result.current.paginatedData).toHaveLength(10);
    expect(result.current.endIndex).toBe(10);
  });

  it('[22] NaN / Infinity pageSize disables paging', () => {
    for (const size of [NaN, Infinity, -Infinity]) {
      const { result } = renderHook(() => usePagination(LARGE_DATA, size));
      expect(result.current.totalPages).toBe(1);
      expect(result.current.paginatedData).toHaveLength(50);
      expect(result.current.startIndex).toBe(0);
      expect(result.current.endIndex).toBe(50);
    }
  });

  it('[22] fractional and NaN page values are normalized', () => {
    const frac = renderHook(() => usePagination(LARGE_DATA, 10, undefined, 2.7));
    expect(frac.result.current.currentPage).toBe(2);
    expect(frac.result.current.paginatedData[0].id).toBe(11);
    expect(frac.result.current.startIndex).toBe(11);

    const nan = renderHook(() => usePagination(LARGE_DATA, 10, undefined, NaN));
    expect(nan.result.current.currentPage).toBe(1);
    expect(nan.result.current.paginatedData[0].id).toBe(1);
    expect(nan.result.current.pageNumbers).toEqual([1, 2, 3, 4, 5]);
  });

  it('[22] goToPage normalizes its argument', () => {
    const onPageChange = vi.fn();
    const { result } = renderHook(() => usePagination(LARGE_DATA, 10, onPageChange));
    act(() => result.current.goToPage(3.9));
    expect(result.current.currentPage).toBe(3);
    act(() => result.current.goToPage(NaN));
    expect(result.current.currentPage).toBe(1);
    expect(onPageChange.mock.calls).toEqual([[3], [1]]);
  });

  it('[22] Table hides pagination controls for a non-finite pageSize', () => {
    renderTable({ data: LARGE_DATA, pageSize: Infinity });
    expect(screen.queryByRole('navigation', { name: 'Table pagination' })).toBeNull();
  });

  // [30] Zero search matches over non-empty data shows emptyMessage.
  it('[30] shows emptyMessage when the search matches nothing', async () => {
    const user = userEvent.setup();
    renderTable({ isSearchable: true, emptyMessage: 'Nothing here!' });
    await user.type(screen.getByLabelText('Search table data'), 'zzzz-no-match');
    expect(screen.getByText('Nothing here!')).toBeInTheDocument();
    // The search box stays so the user can change the query.
    expect(screen.getByLabelText('Search table data')).toBeInTheDocument();
  });

  // Codex #21 [3]: numbers order before text, so mixed columns have one consistent order.
  it('[23] mixed numeric and text values sort transitively (numbers first)', () => {
    const rows = [
      { id: 1, v: '1a' },
      { id: 2, v: '10' },
      { id: 3, v: '2' },
    ];
    for (const perm of [[0, 1, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
      const data = perm.map((i) => rows[i]);
      const asc = renderHook(() => useSort(data, undefined, { key: 'v', direction: 'asc' }));
      expect(asc.result.current.sortedData.map((r) => r.v)).toEqual(['2', '10', '1a']);
      const desc = renderHook(() => useSort(data, undefined, { key: 'v', direction: 'desc' }));
      expect(desc.result.current.sortedData.map((r) => r.v)).toEqual(['1a', '10', '2']);
    }
  });

  // [23] Comparator antisymmetry for nullish values.
  it('[23] nullish values sort last in both directions, keeping their relative order', () => {
    const rows = [
      { id: 1, v: null },
      { id: 2, v: 'b' },
      { id: 3, v: undefined },
      { id: 4, v: 'a' },
      { id: 5, v: null },
    ];
    const asc = renderHook(() => useSort(rows, undefined, { key: 'v', direction: 'asc' }));
    expect(asc.result.current.sortedData.map((r) => r.id)).toEqual([4, 2, 1, 3, 5]);
    const desc = renderHook(() => useSort(rows, undefined, { key: 'v', direction: 'desc' }));
    expect(desc.result.current.sortedData.map((r) => r.id)).toEqual([2, 4, 1, 3, 5]);
  });
});

describe('Comparator antisymmetry (#21 [23])', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('[23] two nullish values compare equal in both argument orders', () => {
    type Row = { id: number; v: string | null | undefined };
    const rows: Row[] = [{ id: 1, v: null }, { id: 2, v: undefined }, { id: 3, v: 'a' }];
    let comparator: ((a: Row, b: Row) => number) | undefined;
    const realSort = Array.prototype.sort;
    vi.spyOn(Array.prototype, 'sort').mockImplementation(function (this: Row[], fn?: (a: Row, b: Row) => number) {
      comparator = fn;
      return realSort.call(this, fn) as Row[];
    } as typeof Array.prototype.sort);

    for (const direction of ['asc', 'desc'] as const) {
      comparator = undefined;
      renderHook(() => useSort(rows, undefined, { key: 'v', direction }));
      expect(comparator).toBeDefined();
      const [nul, und, a] = rows;
      expect(comparator!(nul, und)).toBe(0);
      expect(comparator!(und, nul)).toBe(0);
      // nullish still sorts last regardless of direction
      expect(comparator!(nul, a)).toBeGreaterThan(0);
      expect(comparator!(a, und)).toBeLessThan(0);
    }
  });
});
