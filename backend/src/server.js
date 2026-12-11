import { connectDB } from './config/db.js';
import { env, validateProductionEnv } from './config/env.js';
import { createApp } from './app.js';

async function start() {
  validateProductionEnv();
  await connectDB();
  const app = createApp();
  app.listen(env.port, () => {
    console.log(
      JSON.stringify({
        level: 'info',
        message: `HMS backend listening on port ${env.port}`,
        env: env.nodeEnv,
      })
    );
  });
}

start().catch((err) => {
  console.error('Failed to start HMS backend:', err?.message || err);
  process.exit(1);
});
