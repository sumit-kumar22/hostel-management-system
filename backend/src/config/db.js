import mongoose from 'mongoose';
import { env } from './env.js';

export async function connectDB(uri = env.mongodbUri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  return mongoose.connection;
}

/**
 * Runs `fn(session)` inside a MongoDB transaction when supported (replica set / Atlas).
 * Falls back to non-transactional execution on standalone dev MongoDB instances where
 * transactions are unsupported (code 20 / IllegalOperation).
 */
export async function withTransaction(fn) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } catch (err) {
    const msg = String(err?.message || '');
    if (
      err?.code === 20 ||
      msg.includes('Transaction numbers are only allowed on a replica set member')
    ) {
      return fn(null);
    }
    throw err;
  } finally {
    await session.endSession();
  }
}
