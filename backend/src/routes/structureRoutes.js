import express from 'express';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { Allocation } from '../models/Allocation.js';
import { Bed, Building, computeRoomStatus, Floor, Hostel, Room } from '../models/Structure.js';
import { recordAudit } from '../utils/audit.js';
import { AppError } from '../utils/errors.js';
import { assertSameHostel, assertValidObjectId } from '../utils/scope.js';
import { bedStatusSchema, buildingSchema, floorSchema, roomSchema } from '../validators/schemas.js';

export const structureRouter = express.Router();

structureRouter.use(authenticate);

structureRouter.get('/summary', async (req, res) => {
  const hostelFilter = { hostelId: req.user.hostelId };
  const [hostels, buildings, floors, rooms, beds] = await Promise.all([
    Hostel.find({ _id: req.user.hostelId }).lean(),
    Building.find(hostelFilter).lean(),
    Floor.find(hostelFilter).lean(),
    Room.find(hostelFilter).lean(),
    Bed.find(hostelFilter).lean(),
  ]);

  const enrichedRooms = rooms.map((r) => {
    const roomBeds = beds.filter((b) => String(b.roomId) === String(r._id));
    const building = buildings.find((b) => String(b._id) === String(r.buildingId));
    const floor = floors.find((f) => String(f._id) === String(r.floorId));
    return {
      ...r,
      buildingName: building?.name || '—',
      floorName: floor?.name || '—',
      beds: roomBeds,
      derivedStatus: computeRoomStatus(roomBeds),
      occupiedCount: roomBeds.filter((b) => b.status === 'Occupied').length,
      availableCount: roomBeds.filter((b) => b.status === 'Available').length,
    };
  });

  res.json({ hostels, buildings, floors, rooms: enrichedRooms, beds });
});

structureRouter.post(
  '/buildings',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN'),
  async (req, res) => {
    const data = buildingSchema.parse(req.body);
    if (data.hostelId && String(data.hostelId) !== String(req.user.hostelId)) {
      throw new AppError('Cannot create buildings inside another hostel.', 403, 'FORBIDDEN');
    }
    const hostel = await Hostel.findById(req.user.hostelId);
    if (!hostel) throw new AppError('Hostel must exist before adding buildings.', 400);

    const building = await Building.create({
      hostelId: hostel._id,
      name: data.name,
      code: data.code.toUpperCase(),
      category: data.category,
    });

    await recordAudit({
      hostelId: hostel._id,
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'BUILDING_CREATED',
      module: 'Structure',
      recordId: building._id,
      summary: `Created building ${building.name} (${building.code})`,
      ip: req.ip,
    });

    res.status(201).json(building);
  }
);

structureRouter.post(
  '/floors',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN'),
  async (req, res) => {
    const data = floorSchema.parse(req.body);
    const building = await Building.findById(data.buildingId);
    if (!building) throw new AppError('Building not found.', 404);
    assertSameHostel(building, req.user);

    const floor = await Floor.create({
      hostelId: building.hostelId,
      buildingId: building._id,
      name: data.name,
      number: data.number,
    });

    await recordAudit({
      hostelId: req.user.hostelId,
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'FLOOR_CREATED',
      module: 'Structure',
      recordId: floor._id,
      summary: `Created floor ${floor.name} in ${building.name}`,
      ip: req.ip,
    });

    res.status(201).json(floor);
  }
);

structureRouter.post(
  '/rooms',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN'),
  async (req, res) => {
    const data = roomSchema.parse(req.body);
    const floor = await Floor.findById(data.floorId);
    if (!floor) throw new AppError('Floor not found.', 404);
    assertSameHostel(floor, req.user);

    const building = await Building.findById(data.buildingId);
    if (!building) throw new AppError('Building not found.', 404);
    assertSameHostel(building, req.user);
    if (String(floor.buildingId) !== String(building._id)) {
      throw new AppError('Floor does not belong to selected building.', 400, 'HIERARCHY_MISMATCH');
    }

    const room = await Room.create({
      hostelId: floor.hostelId,
      buildingId: building._id,
      floorId: floor._id,
      code: data.code.toUpperCase(),
      type: data.type,
      capacity: data.capacity,
      category: data.category,
      facilities: ['Study Table', 'Cupboard', 'Ceiling Fan'],
      feePlanCode: data.feePlanCode || 'FP-STD',
      notes: data.notes || '',
    });

    const bedDocs = Array.from({ length: data.capacity }, (_, i) => ({
      hostelId: floor.hostelId,
      roomId: room._id,
      code: `${room.code}-${i + 1}`,
      status: 'Available',
    }));
    const beds = await Bed.insertMany(bedDocs);

    await recordAudit({
      hostelId: req.user.hostelId,
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'ROOM_CREATED',
      module: 'Structure',
      recordId: room._id,
      summary: `Created room ${room.code} with ${beds.length} beds`,
      ip: req.ip,
    });

    res.status(201).json({ room, beds });
  }
);

structureRouter.patch(
  '/beds/:id/status',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN'),
  async (req, res) => {
    const id = assertValidObjectId(req.params.id, 'bed ID');
    const { status } = bedStatusSchema.parse(req.body);
    const bed = await Bed.findById(id);
    if (!bed) throw new AppError('Bed not found.', 404);
    assertSameHostel(bed, req.user);

    const activeAlloc = await Allocation.findOne({ bedId: bed._id, status: 'Active' });
    if (activeAlloc && status !== 'Occupied') {
      throw new AppError(
        'Cannot change bed status while an active student allocation exists.',
        409,
        'ACTIVE_ALLOCATION_EXISTS'
      );
    }

    const prev = bed.status;
    bed.status = status;
    await bed.save();

    await recordAudit({
      hostelId: req.user.hostelId,
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'BED_STATUS_UPDATED',
      module: 'Structure',
      recordId: bed._id,
      summary: `Updated bed ${bed.code} from ${prev} to ${status}`,
      before: { status: prev },
      after: { status },
      ip: req.ip,
    });

    res.json(bed);
  }
);
