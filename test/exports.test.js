import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../src/index.js';

test('the package root exports the functions the README lists', () => {
  const functions = [
    'loadConfig', 'loadPersonas', 'runSmoke', 'buildEvidence', 'verifyEvidence',
    'evaluateRoute', 'classifyConsoleMessage', 'checkAuthInvariant', 'buildPlan', 'checkFreshness',
    'layoutProblems', 'isProtectedPath', 'waitForServer', 'layoutCoverageProblems',
  ];
  for (const name of functions) assert.equal(typeof api[name], 'function', `${name} is not exported`);
  assert.deepEqual(api.DEFAULT_LAYOUT_VIEWPORTS.map((viewport) => viewport.width), [375, 768, 1024, 1440]);
});
