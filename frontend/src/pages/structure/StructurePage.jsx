import React, { useEffect, useState } from 'react';
import { Building2, Layers, Plus } from 'lucide-react';
import { FormField } from '../../components/FormField';
import { Modal } from '../../components/Modal';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useHmsVersion } from '../../hooks/useHmsSubscription';
import { structureService } from '../../services/structureService';

export function StructurePage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const version = useHmsVersion();

  const [data, setData] = useState(null);
  const [buildingModal, setBuildingModal] = useState(false);
  const [floorModal, setFloorModal] = useState(false);
  const [roomModal, setRoomModal] = useState(false);

  const [bForm, setBForm] = useState({ name: '', code: '', category: 'Boys' });
  const [fForm, setFForm] = useState({ buildingId: 'B1', name: '', number: 2 });
  const [rForm, setRForm] = useState({
    buildingId: 'B1',
    floorId: 'FL-1',
    code: '',
    type: 'Double Sharing',
    capacity: 2,
    category: 'Boys',
    feePlanId: 'FP-STD',
  });

  useEffect(() => {
    structureService.getStructureSummary().then(setData);
  }, [version]);

  if (!data) return <div className="card">Loading hostel hierarchy...</div>;

  const handleAddBuilding = async (e) => {
    e.preventDefault();
    try {
      await structureService.addBuilding(bForm, user.name);
      addToast('Building added.', 'success');
      setBuildingModal(false);
      setBForm({ name: '', code: '', category: 'Boys' });
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleAddFloor = async (e) => {
    e.preventDefault();
    try {
      await structureService.addFloor(fForm, user.name);
      addToast('Floor added.', 'success');
      setFloorModal(false);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleAddRoom = async (e) => {
    e.preventDefault();
    try {
      await structureService.addRoom(rForm, user.name);
      addToast(`Room ${rForm.code} and ${rForm.capacity} beds created.`, 'success');
      setRoomModal(false);
      setRForm({ ...rForm, code: '' });
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Hostel Structure Hierarchy</h1>
          <p className="page-description">
            Hostel → Building → Floor → Room → Bed configuration.
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setBuildingModal(true)}>
            <Plus size={14} aria-hidden="true" /> Add Building
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setFloorModal(true)}>
            <Plus size={14} aria-hidden="true" /> Add Floor
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setRoomModal(true)}>
            <Plus size={14} aria-hidden="true" /> Add Room & Beds
          </button>
        </div>
      </div>

      {data.hostels.map((h) => (
        <div key={h.id} className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h2 className="card-title">{h.name} ({h.code})</h2>
              <p className="card-subtitle">{h.type} · {h.address}</p>
            </div>
            <span className="badge badge-info">Multi-branch ready (`hostelId: {h.id}`)</span>
          </div>
        </div>
      ))}

      <div className="grid grid-cols-2">
        {data.buildings.map((b) => {
          const bFloors = data.floors.filter((f) => f.buildingId === b.id);
          const bRooms = data.rooms.filter((r) => r.buildingId === b.id);
          const bBeds = bRooms.flatMap((r) => r.beds);
          return (
            <div key={b.id} className="card">
              <div className="card-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Building2 size={20} style={{ color: 'var(--color-primary)' }} aria-hidden="true" />
                  <div>
                    <h3 className="card-title">{b.name}</h3>
                    <div className="card-subtitle">
                      Code: {b.code} · Category: {b.category}
                    </div>
                  </div>
                </div>
                <span className="badge badge-neutral">{bBeds.length} Beds</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {bFloors.map((f) => {
                  const fRooms = bRooms.filter((r) => r.floorId === f.id);
                  return (
                    <div key={f.id} style={{ padding: 12, background: 'var(--bg-subtle)', borderRadius: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600, fontSize: 13 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <Layers size={14} aria-hidden="true" /> {f.name}
                        </span>
                        <span>{fRooms.length} room(s)</span>
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                        {fRooms.map((r) => (
                          <span key={r.id} className="badge badge-info">
                            {r.code} ({r.occupiedCount}/{r.capacity})
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modals */}
      <Modal
        open={buildingModal}
        title="Add Building"
        onClose={() => setBuildingModal(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setBuildingModal(false)}>Cancel</button>
            <button type="submit" form="add-building-form" className="btn btn-primary">Create Building</button>
          </>
        }
      >
        <form id="add-building-form" onSubmit={handleAddBuilding} className="form-grid">
          <FormField label="Building Name" htmlFor="bld-name" required>
            <input id="bld-name" className="form-control" value={bForm.name} onChange={(e) => setBForm({ ...bForm, name: e.target.value })} required />
          </FormField>
          <FormField label="Code" htmlFor="bld-code" required>
            <input id="bld-code" className="form-control" placeholder="BLK-C" value={bForm.code} onChange={(e) => setBForm({ ...bForm, code: e.target.value })} required />
          </FormField>
          <FormField label="Category" htmlFor="bld-cat" required>
            <select id="bld-cat" className="form-control" value={bForm.category} onChange={(e) => setBForm({ ...bForm, category: e.target.value })}>
              <option value="Boys">Boys</option>
              <option value="Girls">Girls</option>
            </select>
          </FormField>
        </form>
      </Modal>

      <Modal
        open={floorModal}
        title="Add Floor"
        onClose={() => setFloorModal(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setFloorModal(false)}>Cancel</button>
            <button type="submit" form="add-floor-form" className="btn btn-primary">Create Floor</button>
          </>
        }
      >
        <form id="add-floor-form" onSubmit={handleAddFloor} className="form-grid">
          <FormField label="Building" htmlFor="fl-bld" required>
            <select id="fl-bld" className="form-control" value={fForm.buildingId} onChange={(e) => setFForm({ ...fForm, buildingId: e.target.value })}>
              {data.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </FormField>
          <FormField label="Floor Name" htmlFor="fl-name" required>
            <input id="fl-name" className="form-control" placeholder="Second Floor" value={fForm.name} onChange={(e) => setFForm({ ...fForm, name: e.target.value })} required />
          </FormField>
          <FormField label="Floor Number" htmlFor="fl-num" required>
            <input id="fl-num" type="number" className="form-control" value={fForm.number} onChange={(e) => setFForm({ ...fForm, number: e.target.value })} required />
          </FormField>
        </form>
      </Modal>

      <Modal
        open={roomModal}
        title="Add Room & Auto-Generate Beds"
        onClose={() => setRoomModal(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setRoomModal(false)}>Cancel</button>
            <button type="submit" form="add-room-form" className="btn btn-primary">Create Room</button>
          </>
        }
      >
        <form id="add-room-form" onSubmit={handleAddRoom} className="form-grid">
          <FormField label="Building" htmlFor="rm-bld" required>
            <select
              id="rm-bld"
              className="form-control"
              value={rForm.buildingId}
              onChange={(e) => {
                const bld = data.buildings.find((b) => b.id === e.target.value);
                const firstFloor = data.floors.find((f) => f.buildingId === e.target.value);
                setRForm({
                  ...rForm,
                  buildingId: e.target.value,
                  floorId: firstFloor?.id || '',
                  category: bld?.category || 'Boys',
                });
              }}
            >
              {data.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </FormField>
          <FormField label="Floor" htmlFor="rm-fl" required>
            <select id="rm-fl" className="form-control" value={rForm.floorId} onChange={(e) => setRForm({ ...rForm, floorId: e.target.value })}>
              {data.floors.filter((f) => f.buildingId === rForm.buildingId).map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Room Code" htmlFor="rm-code" required>
            <input id="rm-code" className="form-control" placeholder="A-202" value={rForm.code} onChange={(e) => setRForm({ ...rForm, code: e.target.value })} required />
          </FormField>
          <FormField label="Room Type" htmlFor="rm-type" required>
            <select id="rm-type" className="form-control" value={rForm.type} onChange={(e) => setRForm({ ...rForm, type: e.target.value })}>
              <option>Single</option>
              <option>Double Sharing</option>
              <option>Triple Sharing</option>
              <option>Dormitory</option>
            </select>
          </FormField>
          <FormField label="Bed Capacity (1–8)" htmlFor="rm-cap" required>
            <input id="rm-cap" type="number" min={1} max={8} className="form-control" value={rForm.capacity} onChange={(e) => setRForm({ ...rForm, capacity: e.target.value })} required />
          </FormField>
          <FormField label="Fee Plan" htmlFor="rm-fp" required>
            <select id="rm-fp" className="form-control" value={rForm.feePlanId} onChange={(e) => setRForm({ ...rForm, feePlanId: e.target.value })}>
              <option value="FP-STD">Standard Double Sharing</option>
              <option value="FP-ECO">Triple Sharing</option>
              <option value="FP-AC">AC Double Sharing</option>
            </select>
          </FormField>
        </form>
      </Modal>
    </div>
  );
}
