import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { createApp } from './app.js';

async function start() {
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
  console.error('Failed to start HMS backend:', err);
  process.exit(1);
});
