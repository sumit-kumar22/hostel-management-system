import { apiRequest, USE_MOCKS } from './apiClient';
import { computeRoomStatus, hmsStore, withDelay } from './hmsStore';

export const structureService = {
  async getStructureSummary() {
    if (!USE_MOCKS) {
      const data = await apiRequest('/structure/summary');
      return {
        hostels: data.hostels.map((h) => ({ ...h, id: h._id })),
        buildings: data.buildings.map((b) => ({ ...b, id: b._id })),
        floors: data.floors.map((f) => ({ ...f, id: f._id })),
        rooms: data.rooms.map((r) => ({
          ...r,
          id: r._id,
          beds: (r.beds || []).map((b) => ({ ...b, id: b._id })),
        })),
        beds: data.beds.map((b) => ({ ...b, id: b._id })),
      };
    }

    const buildings = hmsStore.state.buildings;
    const floors = hmsStore.state.floors;
    const rooms = hmsStore.state.rooms.map((room) => {
      const beds = hmsStore.state.beds.filter((b) => b.roomId === room.id);
      const building = buildings.find((b) => b.id === room.buildingId);
      const floor = floors.find((f) => f.id === room.floorId);
      return {
        ...room,
        buildingName: building?.name || '—',
        floorName: floor?.name || '—',
        beds,
        derivedStatus: computeRoomStatus(beds),
        occupiedCount: beds.filter((b) => b.status === 'Occupied').length,
        availableCount: beds.filter((b) => b.status === 'Available').length,
      };
    });

    return withDelay({
      hostels: hmsStore.state.hostels,
      buildings,
      floors,
      rooms,
      beds: hmsStore.state.beds,
    });
  },

  async addBuilding({ name, code, category }, actorName) {
    if (!USE_MOCKS) {
      return apiRequest('/structure/buildings', { method: 'POST', body: { name, code, category } });
    }
    const newB = {
      id: hmsStore.nextId('BLD'),
      hostelId: 'H1',
      name: name.trim(),
      code: code.trim().toUpperCase(),
      category,
      wardenId: null,
    };
    hmsStore.state.buildings.push(newB);
    hmsStore.appendAudit({
      actor: actorName,
      action: 'BUILDING_CREATED',
      module: 'Structure',
      recordId: newB.id,
      summary: `Added building ${newB.name} (${newB.code})`,
    });
    hmsStore.emit();
    return withDelay(newB);
  },

  async addFloor({ buildingId, name, number }, actorName) {
    if (!USE_MOCKS) {
      return apiRequest('/structure/floors', { method: 'POST', body: { buildingId, name, number } });
    }
    const newF = {
      id: hmsStore.nextId('FL'),
      hostelId: 'H1',
      buildingId,
      name: name.trim(),
      number: Number(number),
    };
    hmsStore.state.floors.push(newF);
    hmsStore.appendAudit({
      actor: actorName,
      action: 'FLOOR_CREATED',
      module: 'Structure',
      recordId: newF.id,
      summary: `Added floor ${newF.name}`,
    });
    hmsStore.emit();
    return withDelay(newF);
  },

  async addRoom({ buildingId, floorId, code, type, capacity, category, feePlanId, notes }, actorName) {
    if (!USE_MOCKS) {
      return apiRequest('/structure/rooms', {
        method: 'POST',
        body: { buildingId, floorId, code, type, capacity, category, feePlanCode: feePlanId, notes },
      });
    }
    const dup = hmsStore.state.rooms.some((r) => r.code.toLowerCase() === code.trim().toLowerCase());
    if (dup) throw new Error(`Room code ${code} already exists.`);

    const roomId = hmsStore.nextId('RM');
    const cap = Math.max(1, Math.min(8, Number(capacity)));
    const newRoom = {
      id: roomId,
      hostelId: 'H1',
      buildingId,
      floorId,
      code: code.trim().toUpperCase(),
      type,
      capacity: cap,
      category,
      facilities: ['Study Table', 'Cupboard', 'Ceiling Fan'],
      feePlanId: feePlanId || 'FP-STD',
      notes: notes || '',
    };
    hmsStore.state.rooms.push(newRoom);

    for (let i = 1; i <= cap; i += 1) {
      hmsStore.state.beds.push({
        id: hmsStore.nextId('BED'),
        hostelId: 'H1',
        roomId,
        code: `${newRoom.code}-${i}`,
        status: 'Available',
      });
    }

    hmsStore.appendAudit({
      actor: actorName,
      action: 'ROOM_CREATED',
      module: 'Structure',
      recordId: roomId,
      summary: `Created room ${newRoom.code} with ${cap} beds`,
    });
    hmsStore.emit();
    return withDelay(newRoom);
  },

  async updateBedStatus(bedId, status, actorName) {
    if (!USE_MOCKS) {
      return apiRequest(`/structure/beds/${bedId}/status`, { method: 'PATCH', body: { status } });
    }
    const bed = hmsStore.state.beds.find((b) => b.id === bedId);
    if (!bed) throw new Error('Bed not found.');
    const activeAlloc = hmsStore.state.allocations.find(
      (a) => a.bedId === bedId && a.status === 'Active'
    );
    if (activeAlloc && status !== 'Occupied') {
      throw new Error('Cannot change bed status while an active student allocation exists. Complete check-out or transfer first.');
    }
    const prev = bed.status;
    bed.status = status;
    hmsStore.appendAudit({
      actor: actorName,
      action: 'BED_STATUS_UPDATED',
      module: 'Structure',
      recordId: bedId,
      summary: `Changed bed ${bed.code} status from ${prev} to ${status}`,
    });
    hmsStore.emit();
    return withDelay(bed);
  },
};
