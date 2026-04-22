/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Async utility for Soma Sana / StudyHub
 * Responsibilities: Providing timeout protection for promises to prevent infinite loading.
 */

export async function withTimeout<T>(
  promise: Promise<T> | PromiseLike<T>,
  ms = 10000
): Promise<T> {
  let timeoutId: any;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error("Request timeout"));
    }, ms);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    clearTimeout(timeoutId);
  }
}
