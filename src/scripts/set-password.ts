/**
 * Sets a new password for an existing user, hashed the same way as at
 * registration. For when a password no longer works, e.g. after
 * PASSWORD_HASHING_SECRET changed or it was stored without hashing.
 *
 *   npm run user:set-password -- someone@example.com
 *
 * The password is typed at a hidden prompt, never passed as an argument, so
 * it doesn't end up in shell history.
 */
import 'dotenv/config';
import * as argon2 from 'argon2';
import { createInterface } from 'readline';
import { Writable } from 'stream';
import dataSource from '../database/data-source';
import { User } from '../database/typeorm-entities/user.entity';

/**
 * One readline for every question, so answers typed (or piped) ahead aren't
 * lost between prompts. Its output is swallowed so typed characters aren't
 * echoed; the questions are written to stdout directly.
 */
const hiddenPrompt = () => {
  const silent = new Writable({
    write(_chunk, _encoding, callback) {
      callback();
    },
  });
  const rl = createInterface({
    input: process.stdin,
    output: silent,
    terminal: true,
  });
  const lines: string[] = [];
  const waiting: ((line: string) => void)[] = [];
  rl.on('line', (line) => {
    const next = waiting.shift();
    if (next) next(line);
    else lines.push(line);
  });
  return {
    ask: (question: string) => {
      process.stdout.write(question);
      return new Promise<string>((resolve) => {
        const finish = (line: string) => {
          process.stdout.write('\n');
          resolve(line);
        };
        const buffered = lines.shift();
        if (buffered !== undefined) finish(buffered);
        else waiting.push(finish);
      });
    },
    close: () => rl.close(),
  };
};

const main = async () => {
  const email = process.argv[2];
  const secret = process.env.PASSWORD_HASHING_SECRET;
  if (!email) {
    throw new Error('Usage: npm run user:set-password -- <email>');
  }
  if (!secret) {
    throw new Error('PASSWORD_HASHING_SECRET is not set in .env');
  }

  await dataSource.initialize();
  try {
    const users = dataSource.getRepository(User);
    const user = await users.findOneBy({ email });
    if (!user) {
      throw new Error(`No user with email ${email}`);
    }

    const prompt = hiddenPrompt();
    const password = await prompt.ask(`New password for ${email}: `);
    const confirmation = await prompt.ask('Repeat it: ');
    prompt.close();
    if (password !== confirmation) {
      throw new Error("The passwords don't match");
    }
    if (password.length < 6) {
      throw new Error('The password must be at least 6 characters');
    }

    const hash = await argon2.hash(password, { secret: Buffer.from(secret) });
    await users.update({ id: user.id }, { password: hash });
    console.log(`Password updated for ${email}. You can log in now.`);
  } finally {
    await dataSource.destroy();
  }
};

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
