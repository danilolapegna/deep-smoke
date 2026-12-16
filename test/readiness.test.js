import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { waitForServer } from '../src/readiness.js';
import { EnvironmentError } from '../src/errors.js';

/**
 * A browser whose request context answers from a script.
 *
 * @param {(number|Error)[]} answers Statuses or errors, consumed in order; the last one repeats.
 * @returns {object} Fake browser with a record of what it was asked.
 */
function fakeBrowser(answers) {
  const queue = [...answers];
  const record = { contexts: [], requests: 0, closed: 0 };
  return {
    record,
    async newContext(options) {
      record.contexts.push(options);
      return {
        request: {
          async get() {
            record.requests += 1;
            const answer = queue.length > 1 ? queue.shift() : queue[0];
            if (answer instanceof Error) throw answer;
            return { status: () => answer, dispose: async () => {} };
          },
        },
        async close() {
          record.closed += 1;
        },
      };
    },
  };
}

/**
 * A clock that only moves when the code under test sleeps.
 *
 * @returns {{now: () => number, sleep: (ms: number) => Promise<void>}} Clock.
 */
function manualClock() {
  let time = 0;
  return {
    now: () => time,
    sleep: async (ms) => {
      time += ms;
    },
  };
}

const REFUSED = () => new Error('connect ECONNREFUSED 127.0.0.1:4173');
const BASE = 'http://127.0.0.1:4173';

describe('waitForServer', () => {
  it('waits through a server that is still booting', async () => {
    const browser = fakeBrowser([REFUSED(), REFUSED(), 200]);
    const outcome = await waitForServer({ browser, baseUrl: BASE, timeoutMs: 5_000, ...manualClock() });
    assert.deepEqual(outcome, { ready: true, status: 200, attempts: 3 });
    assert.equal(browser.record.closed, 1, 'the request context is closed');
  });

  it('counts a 404 or a redirect at the root as a server that is up', async () => {
    const outcome = await waitForServer({ browser: fakeBrowser([404]), baseUrl: BASE, timeoutMs: 5_000, ...manualClock() });
    assert.equal(outcome.ready, true);
  });

  it('stops the run with exit code 3 when nothing answers', async () => {
    const browser = fakeBrowser([REFUSED()]);
    await assert.rejects(
      waitForServer({ browser, baseUrl: BASE, timeoutMs: 1_000, ...manualClock() }),
      (error) => {
        assert.ok(error instanceof EnvironmentError);
        assert.equal(error.exitCode, 3);
        assert.match(error.message, /Nothing answered at http:\/\/127\.0\.0\.1:4173 within 1000 ms \(connect ECONNREFUSED/);
        assert.match(error.message, /No route was crawled/);
        return true;
      },
    );
    assert.equal(browser.record.closed, 1);
  });

  it('crawls anyway when the server answers, even with an error status', async () => {
    const outcome = await waitForServer({ browser: fakeBrowser([503]), baseUrl: BASE, timeoutMs: 1_000, ...manualClock() });
    assert.equal(outcome.ready, false);
    assert.equal(outcome.status, 503);
  });

  it('asks exactly once when the startup window is zero', async () => {
    const browser = fakeBrowser([REFUSED()]);
    await assert.rejects(waitForServer({ browser, baseUrl: BASE, timeoutMs: 0, ...manualClock() }), EnvironmentError);
    assert.equal(browser.record.requests, 1);
  });

  it('uses the same certificate rule as the crawl', async () => {
    const browser = fakeBrowser([200]);
    await waitForServer({ browser, baseUrl: BASE, timeoutMs: 1_000, ignoreHTTPSErrors: true, ...manualClock() });
    assert.equal(browser.record.contexts[0].ignoreHTTPSErrors, true);
  });
});
