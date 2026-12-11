import mongoose from 'mongoose';

const sessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
    lastActivityAt: { type: Date, default: Date.now },
    revokedAt: { type: Date, default: null },
    rotatedFrom: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', default: null },
    userAgentHash: { type: String, default: null },
    ip: { type: String, default: 'unknown' },
  },
  { timestamps: true }
);

export const Session = mongoose.model('Session', sessionSchema);
