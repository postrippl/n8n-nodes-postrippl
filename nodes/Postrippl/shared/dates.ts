/** A date without a time zone, as n8n's date picker gives it: "2026-01-05T09:00:00". */
const LOCAL_DATE_TIME = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?))?$/;

/** How far ahead of UTC a time zone is at a moment, in milliseconds. */
function zoneOffset(at: number, timeZone: string): number {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone,
		hourCycle: 'h23',
		year: 'numeric',
		month: 'numeric',
		day: 'numeric',
		hour: 'numeric',
		minute: 'numeric',
		second: 'numeric',
	}).formatToParts(at);
	const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
	const wallClock = Date.UTC(
		get('year'),
		get('month') - 1,
		get('day'),
		get('hour'),
		get('minute'),
		get('second'),
	);
	return wallClock - Math.floor(at / 1000) * 1000;
}

/**
 * The moment a date parameter means. One without a time zone is a clock time in
 * the workflow's zone; `new Date` would read it in the zone of the n8n server.
 */
export function toDate(value: unknown, timeZone: string): Date {
	const local = typeof value === 'string' ? LOCAL_DATE_TIME.exec(value.trim()) : null;
	if (!local) {
		return new Date(value as string);
	}
	const asUtc = new Date(`${local[1]}T${local[2] ?? '00:00'}Z`).getTime();
	if (Number.isNaN(asUtc)) {
		return new Date(Number.NaN);
	}
	// The offset at the guess can differ from the one at the result when the
	// clocks change in between, so it is read again there.
	const guess = asUtc - zoneOffset(asUtc, timeZone);
	return new Date(asUtc - zoneOffset(guess, timeZone));
}
