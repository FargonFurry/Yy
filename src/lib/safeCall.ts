export type SafeResult<T> = { data: T | null; error: string | null };

export async function safeCall<T>(promise: Promise<T>): Promise<SafeResult<T>> {
  try {
    const data = await promise;
    return { data, error: null };
  } catch (e: any) {
    return { data: null, error: e.message || 'Unknown error' };
  }
}
