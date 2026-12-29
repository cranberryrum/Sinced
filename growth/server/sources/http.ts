export class SourceError extends Error {}
/** Fetch that fails in plain words. Never includes a key in an error. */
export async function getJSON(url: string, init: RequestInit, who: string): Promise<any> { return (await getRes(url, init, who)).json().catch(() => { throw new SourceError(`${who} sent something that isn’t JSON.`); }); }
export async function getRes(url: string, init: RequestInit, who: string, allow: number[] = []): Promise<Response> {
  let r: Response;
  try { r = await fetch(url, { ...init, signal: init.signal ?? AbortSignal.timeout(60_000) }); }
  catch (e) { throw new SourceError((e as Error).name === "TimeoutError" ? `${who} took too long to answer.` : `Couldn’t reach ${who}. Check your connection.`); }
  if (r.ok || allow.includes(r.status)) return r;
  // No key goes with Apple's public search, so being turned away means too many requests
  if ((r.status === 403 || r.status === 429) && new URL(url).hostname === "itunes.apple.com") throw new SourceError("Apple is asking us to slow down. Try again in a few minutes.");
  if (r.status === 401 || r.status === 403) throw new SourceError(`${who} refused the request (${r.status}). Check the key and its permissions.`);
  if (r.status === 429) throw new SourceError(`${who} says too many requests. Try again in a few minutes.`);
  throw new SourceError(`${who} returned an error (${r.status}).`);
}
