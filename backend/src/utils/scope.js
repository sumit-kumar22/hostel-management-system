import mongoose from 'mongoose';
import { AppError } from './errors.js';

export function assertValidObjectId(value, label = 'Resource ID') {
  if (!value || !mongoose.isValidObjectId(String(value))) {
    throw new AppError(`Invalid ${label}.`, 400, 'INVALID_ID');
  }
  return String(value);
}

export function assertSameHostel(doc, user, message = 'Access denied across hostels.') {
  if (!doc || !user) {
    throw new AppError(message, 403, 'FORBIDDEN');
  }
  const docHostelId = doc.hostelId?._id ? doc.hostelId._id : doc.hostelId;
  if (docHostelId && String(docHostelId) !== String(user.hostelId)) {
    throw new AppError(message, 403, 'FORBIDDEN');
  }
}

export function assertWardenBuildingScope(buildingId, user, message = 'Access restricted to your assigned building(s).') {
  if (user.role !== 'WARDEN') return;
  if (!buildingId) return;
  const allowed = (user.assignedBuildings || []).map(String);
  if (!allowed.includes(String(buildingId))) {
    throw new AppError(message, 403, 'FORBIDDEN');
  }
}

export function assertStudentOwnershipScope(studentId, user, message = 'Access denied.') {
  const sid = String(studentId);
  if (user.role === 'STUDENT' && sid !== String(user.studentId)) {
    throw new AppError(message, 403, 'FORBIDDEN');
  }
  if (
    user.role === 'GUARDIAN' &&
    !(user.wardStudentIds || []).map(String).includes(sid)
  ) {
    throw new AppError(message, 403, 'FORBIDDEN');
  }
}
