const prisma = require('../db');
const bcrypt = require('bcryptjs');

async function main() {
  if (process.env.CONFIRM_SEED !== 'true') {
    console.error('❌ Refusing to run seed without CONFIRM_SEED=true.');
    process.exit(1);
  }

  const email = (process.env.SEED_SUPER_ADMIN_EMAIL || 'admin@twishhworkspace.com').trim().toLowerCase();
  const rawPassword = process.env.SEED_SUPER_ADMIN_PASSWORD;
  if (!rawPassword || rawPassword.length < 8) {
    console.error('❌ Set SEED_SUPER_ADMIN_PASSWORD (min 8 chars) before running seed.');
    process.exit(1);
  }

  console.log('--- UPSERTING SUPER ADMIN CREDENTIALS ---');
  const masterPassword = await bcrypt.hash(rawPassword, 10);

  await prisma.user.upsert({
    where: { email },
    update: {
      password: masterPassword,
      name: 'Master Admin',
      role: 'SUPER_ADMIN'
    },
    create: {
      email,
      password: masterPassword,
      name: 'Master Admin',
      role: 'SUPER_ADMIN'
    }
  });

  console.log('✅ Super Admin upserted successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Update Failure:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
