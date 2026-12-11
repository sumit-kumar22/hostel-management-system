import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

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
  const total = totalCount ?? rows.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const startIdx = (page - 1) * pageSize;
  const visibleRows = totalCount !== undefined ? rows : rows.slice(startIdx, startIdx + pageSize);

  return (
    <div>
      {/* Desktop Table */}
      <div className="table-wrapper desktop-table">
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col.key} style={col.thStyle}>
                  {col.label}
                </th>
              ))}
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
