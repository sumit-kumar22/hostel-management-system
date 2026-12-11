import React, { useEffect, useState } from 'react';
import { BedDouble, Search } from 'lucide-react';
import { DataStateWrapper } from '../../components/DataStateWrapper';
import { Modal } from '../../components/Modal';
import { ResponsiveTable } from '../../components/ResponsiveTable';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useHmsVersion } from '../../hooks/useHmsSubscription';
import { structureService } from '../../services/structureService';
import { ROLES } from '../../utils/permissions';

export function RoomsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const version = useHmsVersion();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [buildingFilter, setBuildingFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedRoom, setSelectedRoom] = useState(null);

  const canManage = [ROLES.SUPER_ADMIN, ROLES.HOSTEL_ADMIN].includes(user?.role);

  useEffect(() => {
    setLoading(true);
    structureService.getStructureSummary().then((res) => {
      setData(res);
      if (selectedRoom) {
        const refreshed = res.rooms.find((r) => r.id === selectedRoom.id);
        if (refreshed) setSelectedRoom(refreshed);
      }
      setLoading(false);
    });
  }, [version]);

  const rooms = (data?.rooms || []).filter((r) => {
    if (buildingFilter !== 'ALL' && r.buildingId !== buildingFilter) return false;
    if (statusFilter !== 'ALL' && r.derivedStatus !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        r.code.toLowerCase().includes(q) ||
        r.buildingName.toLowerCase().includes(q) ||
        r.type.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleBedStatus = async (bedId, nextStatus) => {
    try {
      await structureService.updateBedStatus(bedId, nextStatus, user.name);
      addToast(`Bed status updated to ${nextStatus}.`, 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const columns = [
    { key: 'code', label: 'Room', render: (r) => <strong>{r.code}</strong> },
    { key: 'buildingName', label: 'Building / Floor', render: (r) => `${r.buildingName} · ${r.floorName}` },
    { key: 'type', label: 'Type & Category', render: (r) => `${r.type} (${r.category})` },
    {
      key: 'beds',
      label: 'Beds (Occupied / Total)',
      render: (r) => (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <BedDouble size={14} aria-hidden="true" />
          {r.occupiedCount} / {r.beds.length} ({r.availableCount} available)
        </span>
      ),
    },
    {
      key: 'derivedStatus',
      label: 'Calculated Room Status',
      render: (r) => <StatusBadge status={r.derivedStatus} />,
    },
    {
      key: 'actions',
      label: 'Inspect Beds',
      render: (r) => (
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelectedRoom(r)}>
          View Beds ({r.beds.length})
        </button>
      ),
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Rooms & Bed Inventory</h1>
          <p className="page-description">
            Room status (Vacant, Partially Occupied, Full, Under Maintenance) is automatically calculated from individual bed statuses.
          </p>
        </div>
      </div>

      <div className="filter-bar">
        <div className="search-input-wrap">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            className="form-control"
            placeholder="Search room code, building, type..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select aria-label="Filter by building" className="form-control" style={{ width: 'auto' }} value={buildingFilter} onChange={(e) => setBuildingFilter(e.target.value)}>
          <option value="ALL">All Buildings</option>
          {(data?.buildings || []).map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
        <select aria-label="Filter by derived room status" className="form-control" style={{ width: 'auto' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="ALL">All Calculated Statuses</option>
          <option value="Vacant">Vacant</option>
          <option value="Partially Occupied">Partially Occupied</option>
          <option value="Full">Full</option>
          <option value="Under Maintenance">Under Maintenance</option>
          <option value="Inactive">Inactive</option>
        </select>
      </div>

      <DataStateWrapper loading={loading} empty={rooms.length === 0} emptyTitle="No rooms match filter">
        <ResponsiveTable columns={columns} rows={rooms} renderMobileHeader={(r) => `Room ${r.code}`} />
      </DataStateWrapper>

      <Modal
        open={Boolean(selectedRoom)}
        title={selectedRoom ? `Room ${selectedRoom.code} — Bed Details` : ''}
        onClose={() => setSelectedRoom(null)}
        footer={
          <button type="button" className="btn btn-secondary" onClick={() => setSelectedRoom(null)}>
            Close
          </button>
        }
      >
        {selectedRoom && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                {selectedRoom.buildingName} · {selectedRoom.floorName} · Facilities: {selectedRoom.facilities.join(', ')}
              </span>
              <StatusBadge status={selectedRoom.derivedStatus} />
            </div>

            {selectedRoom.beds.map((bed) => (
              <div
                key={bed.id}
                style={{
                  padding: 12,
                  border: '1px solid var(--border-light)',
                  borderRadius: 8,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <div>
                  <strong>Bed {bed.code}</strong>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <StatusBadge status={bed.status} />
                  {canManage && bed.status !== 'Occupied' && (
                    <select
                      aria-label={`Change status for bed ${bed.code}`}
                      className="form-control"
                      style={{ width: 'auto', minHeight: 32, padding: '2px 8px', fontSize: 12 }}
                      value={bed.status}
                      onChange={(e) => handleBedStatus(bed.id, e.target.value)}
                    >
                      <option value="Available">Available</option>
                      <option value="Reserved">Reserved</option>
                      <option value="Under Maintenance">Under Maintenance</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
