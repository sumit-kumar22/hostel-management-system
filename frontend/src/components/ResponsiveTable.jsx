import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';

function getComparableValue(row, col) {
  if (col.sortValue) return col.sortValue(row);
  const raw = row[col.key];
  if (raw === null || raw === undefined) return '';
  return raw;
}

export function ResponsiveTable({
  columns,
  rows,
  keyField = 'id',
  page = 1,
  pageSize = 10,
  totalCount,
  onPageChange,
  renderMobileHeader,
}) {
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });

  const sortedRows = useMemo(() => {
    if (!sortConfig.key) return rows;
    const col = columns.find((c) => c.key === sortConfig.key);
    if (!col) return rows;

    const factor = sortConfig.direction === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = getComparableValue(a, col);
      const vb = getComparableValue(b, col);
      if (typeof va === 'number' && typeof vb === 'number') {
        return (va - vb) * factor;
      }
      if (typeof va === 'boolean' && typeof vb === 'boolean') {
        return ((va === vb ? 0 : va ? 1 : -1)) * factor;
      }
      return String(va).localeCompare(String(vb), undefined, { numeric: true, sensitivity: 'base' }) * factor;
    });
  }, [rows, columns, sortConfig]);

  const handleSort = (key) => {
    setSortConfig((prev) => {
      if (prev.key !== key) return { key, direction: 'asc' };
      if (prev.direction === 'asc') return { key, direction: 'desc' };
      return { key: null, direction: 'asc' };
    });
  };

  const total = totalCount ?? sortedRows.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const startIdx = (page - 1) * pageSize;
  const visibleRows = totalCount !== undefined ? sortedRows : sortedRows.slice(startIdx, startIdx + pageSize);

  return (
    <div>
      {/* Desktop Table */}
      <div className="table-wrapper desktop-table">
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((col) => {
                const isSorted = sortConfig.key === col.key;
                const ariaSort = col.sortable
                  ? isSorted
                    ? sortConfig.direction === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : 'none'
                  : undefined;

                return (
                  <th key={col.key} style={col.thStyle} aria-sort={ariaSort}>
                    {col.sortable ? (
                      <button
                        type="button"
                        className="table-sort-btn"
                        onClick={() => handleSort(col.key)}
                      >
                        <span>{col.label}</span>
                        {isSorted ? (
                          sortConfig.direction === 'asc' ? (
                            <ArrowUp size={13} aria-hidden="true" />
                          ) : (
                            <ArrowDown size={13} aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown size={13} style={{ opacity: 0.45 }} aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      col.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => (
              <tr key={row[keyField]}>
                {columns.map((col) => (
                  <td key={col.key} style={col.tdStyle}>
                    {col.render ? col.render(row) : row[col.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards (<= 768px, prevents horizontal scrolling) */}
      <div className="mobile-cards">
        {visibleRows.map((row) => (
          <div key={row[keyField]} className="mobile-card">
            {renderMobileHeader && (
              <div style={{ fontWeight: 600, fontSize: 14, borderBottom: '1px solid var(--border-light)', paddingBottom: 8 }}>
                {renderMobileHeader(row)}
              </div>
            )}
            {columns.map((col) => {
              if (col.hideOnMobile) return null;
              return (
                <div key={col.key} className="mobile-card-row">
                  <span className="mobile-card-label">{col.label}</span>
                  <span style={{ textAlign: 'right' }}>
                    {col.render ? col.render(row) : row[col.key]}
                  </span>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {total > pageSize && onPageChange && (
        <div className="pagination">
          <span>
            Showing {startIdx + 1}–{Math.min(startIdx + visibleRows.length, total)} of {total}
          </span>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
            >
              <ChevronLeft size={14} aria-hidden="true" />
              Prev
            </button>
            <span style={{ padding: '0 6px' }}>
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
            >
              Next
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
