/**
 * Waiting for the app to answer before the crawl starts.
 *
 * A crawl started against a server that is still booting reports every route as
 * broken: a full persona-by-route matrix of failures that describe the harness,
 * not the app. One question asked up front avoids that. Is anything answering
 * at the base URL yet?
 *
 * The answer decides between two different outcomes. Nothing answering, after
 * the whole startup window, is an environment problem: the run stops with exit
 * code 3 and no route is judged. A server that answers, even with an error
 * status, is an app that can be judged, so the crawl goes ahead and reports
 * each route on its own merits.
 */

import { EnvironmentError } from './errors.js';

/** Pause between attempts while the server is starting. */
const POLL_MS = 250;

/**
 * Waits until the base URL answers with a status below 500.
 *
 * Uses a request context from the launched browser, so it follows the same
 * certificate rules as the crawl (`browser.ignoreHTTPSErrors`) and needs no
 * extra dependency.
 *
 * @param {object} input Readiness input.
 * @param {any} input.browser Launched Playwright browser.
 * @param {string} input.baseUrl Base URL of the app.
 * @param {number} input.timeoutMs How long to keep asking. 0 asks once.
 * @param {boolean} [input.ignoreHTTPSErrors] Accept invalid certificates.
 * @param {(message: string) => void} [input.log] Verbose logger.
 * @param {() => number} [input.now] Clock, for tests.
 * @param {(ms: number) => Promise<void>} [input.sleep] Pause, for tests.
 * @returns {Promise<{ready: boolean, status: number|null, attempts: number}>} The last answer.
 * @throws {EnvironmentError} When nothing answered within the window.
 */
export async function waitForServer({
  browser,
  baseUrl,
  timeoutMs,
  ignoreHTTPSErrors = false,
  log = () => {},
  now = Date.now,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}) {
  const context = await browser.newContext({ ignoreHTTPSErrors });
  try {
    const request = context.request;
    if (!request || typeof request.get !== 'function') {
      log('this Playwright build has no request API, so the startup check was skipped');
      return { ready: true, status: null, attempts: 0 };
    }

    const deadline = now() + timeoutMs;
    let attempts = 0;
    let lastStatus = null;
    let lastError = 'no answer';
    for (;;) {
      attempts += 1;
      try {
        const remaining = Math.max(0, deadline - now());
        const response = await request.get(baseUrl, {
          timeout: Math.min(10_000, Math.max(1_000, remaining)),
          failOnStatusCode: false,
          maxRedirects: 10,
        });
        lastStatus = response.status();
        await response.dispose?.().catch?.(() => {});
        if (lastStatus < 500) {
          log(`server answered HTTP ${lastStatus} after ${attempts} attempt(s)`);
          return { ready: true, status: lastStatus, attempts };
        }
      } catch (cause) {
        lastError = firstLine(cause instanceof Error ? cause.message : String(cause));
      }
      const remaining = deadline - now();
      if (remaining <= 0) break;
      await sleep(Math.min(POLL_MS, remaining));
    }

    if (lastStatus !== null) {
      log(`server still answers HTTP ${lastStatus}; crawling anyway, so each route reports its own failure`);
      return { ready: false, status: lastStatus, attempts };
    }
    throw new EnvironmentError(
      `Nothing answered at ${baseUrl} within ${timeoutMs} ms (${lastError}). ` +
        'Start the app first and check --url. If the server is slow to boot, raise startupTimeoutMs ' +
        '(--startup-timeout-ms). No route was crawled.',
    );
  } finally {
    await context.close().catch(() => {});
  }
}

/**
 * First non-empty line of a message.
 *
 * @param {string} value Message.
 * @returns {string} One line.
 */
function firstLine(value) {
  return String(value).split('\n').find((line) => line.trim().length > 0)?.trim() ?? String(value);
}
