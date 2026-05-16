import * as readline from 'readline';
import * as bcrypt from 'bcrypt';

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

function ask(question: string): Promise<string> {
  return new Promise((resolve) => rl.question(question, resolve));
}

async function main() {
  const email = await ask('Owner email: ');
  const password = await ask('Owner password: ');
  rl.close();

  if (!email || !password) {
    console.error('Email and password are required.');
    process.exit(1);
  }

  const hash = await bcrypt.hash(password, 12);

  console.log('\nCopy these into your backend/.env:\n');
  console.log(`OWNER_EMAIL=${email}`);
  console.log(`OWNER_PASSWORD_HASH=${hash}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
