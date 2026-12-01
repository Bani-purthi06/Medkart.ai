// Usage: npm run create-admin -- you@example.com "YourPassword123"
import '../../services/api-gateway/src/load-env';

import { ensurePlatformAdmin } from '@medcompare/auth-service';
import { redisClient } from '@medcompare/cache-service';
import { dbPool } from '@medcompare/persistence-service';

const [email, password] = process.argv.slice(2);

async function run(): Promise<void> {
  if (!email?.includes('@') || !password) {
    console.log('Usage: npm run create-admin -- you@example.com "YourPassword123"');
    process.exitCode = 1;
    return;
  }
  const result = await ensurePlatformAdmin(email, password);
  console.log(`platform admin ${result}: ${email.toLowerCase()}`);
}

run()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await dbPool.end();
    if (redisClient.isOpen) await redisClient.quit();
  });
