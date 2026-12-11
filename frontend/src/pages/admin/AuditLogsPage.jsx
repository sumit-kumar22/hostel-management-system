import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { DataStateWrapper } from '../../components/DataStateWrapper';
import { ResponsiveTable } from '../../components/ResponsiveTable';
import { useHmsVersion } from '../../hooks/useHmsSubscription';
import { adminService } from '../../services/adminService';
import { formatDateTimeIST } from '../../utils/formatters';

export function AuditLogsPage() {
  const version = useHmsVersion();
  const [logs, setLogs] = useState([]);
  const [moduleFilter, setModuleFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    adminService.listAuditLogs({ module: moduleFilter, search }).then(setLogs);
  }, [moduleFilter, search, version]);

  const columns = [
    { key: 'timestamp', label: 'Time (IST)', sortable: true, render: (r) => formatDateTimeIST(r.timestamp) },
    { key: 'actor', label: 'Actor', sortable: true },
    { key: 'module', label: 'Module', sortable: true, render: (r) => <span className="badge badge-info">{r.module}</span> },
    { key: 'action', label: 'Action', sortable: true, render: (r) => <code style={{ fontSize: 12 }}>{r.action}</code> },
    { key: 'summary', label: 'Summary' },
    { key: 'ip', label: 'IP', hideOnMobile: true },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Immutable Audit Logs</h1>
          <p className="page-description">
            Append-only log of sensitive actions across authentication, admissions, allocations, fees, leave, and exports.
          </p>
        </div>
      </div>

      <div className="filter-bar">
        <div className="search-input-wrap">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            className="form-control"
            placeholder="Search actor, action, summary..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <select aria-label="Filter audit logs by module" className="form-control" style={{ width: 'auto' }} value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)}>
          <option value="ALL">All Modules</option>
          <option value="Auth">Auth</option>
          <option value="Admissions">Admissions</option>
          <option value="Allocations">Allocations</option>
          <option value="Fees">Fees</option>
          <option value="Complaints">Complaints</option>
          <option value="Leave">Leave</option>
          <option value="Notices">Notices</option>
          <option value="Staff">Staff</option>
          <option value="Reports">Reports</option>
        </select>
      </div>

      <DataStateWrapper empty={logs.length === 0} emptyTitle="No audit entries match">
        <ResponsiveTable columns={columns} rows={logs} page={page} pageSize={10} onPageChange={setPage} renderMobileHeader={(r) => r.action} />
      </DataStateWrapper>
    </div>
  );
}
