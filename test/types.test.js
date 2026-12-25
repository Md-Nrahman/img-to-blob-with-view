import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

test('the types match how the package is used', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const args = 'node_modules/typescript/bin/tsc --noEmit --strict --module nodenext --target es2022 --lib es2022,dom,dom.iterable --types';
  try {
    execFileSync(process.execPath, [...args.split(' '), '', 'test/usage.ts'], { cwd: root });
  } catch (error) {
    assert.fail(String(error.stdout));
  }
});
