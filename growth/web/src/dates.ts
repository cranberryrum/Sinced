export const today = () => new Date().toLocaleDateString("en-CA");
/** A day that doesn’t exist, from a mistyped address, reads as today */
const noon = (d: string) => { const x = new Date(d + "T12:00:00Z"); return isNaN(+x) ? new Date(today() + "T12:00:00Z") : x; };
export const addDays = (d: string, n: number) => { const x = noon(d); x.setUTCDate(x.getUTCDate() + (n || 0)); return x.toISOString().slice(0, 10); };
export const daysBetween = (a: string, b: string) => Math.round((+noon(b) - +noon(a)) / 864e5);
const f = (o: Intl.DateTimeFormatOptions) => { const x = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...o }); return (d: string) => x.format(noon(d)); };
/** 4 Jan */ export const short = f({ day: "numeric", month: "short" });
/** Mon 4 Jan */ export const withDay = f({ weekday: "short", day: "numeric", month: "short" });
/** January 2027 */ export const month = f({ month: "long", year: "numeric" });
/** 4 January 2027 */ export const full = f({ day: "numeric", month: "long", year: "numeric" });
export const relative = (d: string) => { const n = daysBetween(today(), d); return n === 0 ? "Today" : n === 1 ? "Tomorrow" : n === -1 ? "Yesterday" : n > 1 && n < 7 ? `In ${n} days` : n < 0 && n > -7 ? `${-n} days ago` : short(d); };
export const number = (n: number) => (n >= 10000 ? new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n) : new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(n));
export const plural = (n: number, one: string, many = one + "s") => `${number(n)} ${n === 1 ? one : many}`;
/** The same, inside a sentence: tomorrow, in 3 days, on 13 Jan */
export const midway = (d: string) => { const r = relative(d); return /^\d/.test(r) && !r.endsWith("ago") ? `on ${r}` : r[0]!.toLowerCase() + r.slice(1); };
