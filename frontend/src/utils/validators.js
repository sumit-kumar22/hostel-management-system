/**
 * Client-side form & domain validation helpers.
 */

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

export function isValidIndianPhone(phone) {
  const digits = String(phone || '').replace(/[\s\-+]/g, '');
  return /^(91)?[6-9]\d{9}$/.test(digits);
}

export function validateFileUpload(file, { maxMb = 5, allowedTypes = ['application/pdf', 'image/jpeg', 'image/png'] } = {}) {
  if (!file) return 'Please select a file.';
  if (!allowedTypes.includes(file.type)) {
    return 'Unsupported file type. Allowed: PDF, JPG, PNG.';
  }
  if (file.size > maxMb * 1024 * 1024) {
    return `File exceeds ${maxMb} MB limit.`;
  }
  return null;
}

export function validateLeaveDates(fromIso, expectedReturnIso, isEmergencyException = false) {
  if (!fromIso || !expectedReturnIso) {
    return 'Departure and expected return date/time are required.';
  }
  const from = new Date(fromIso);
  const ret = new Date(expectedReturnIso);
  const now = new Date();
  if (Number.isNaN(from.getTime()) || Number.isNaN(ret.getTime())) {
    return 'Invalid date format.';
  }
  if (!isEmergencyException && from < new Date(now.getTime() - 15 * 60 * 1000)) {
    return 'Past departure dates are rejected unless an authorized emergency exception is recorded.';
  }
  if (ret <= from) {
    return 'Expected return must be after departure time.';
  }
  return null;
}
