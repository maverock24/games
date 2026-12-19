import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('tsconfig.json keeps allowJs and checkJs enabled', () => {
  const url = new URL('../tsconfig.json', import.meta.url);
  const config = JSON.parse(readFileSync(url, 'utf8'));
  assert.equal(
    config.compilerOptions.allowJs,
    true,
    'tsconfig.json must keep compilerOptions.allowJs true',
  );
  assert.equal(
    config.compilerOptions.checkJs,
    true,
    'tsconfig.json must keep compilerOptions.checkJs true',
  );
});
