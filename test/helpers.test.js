// Runs against the build: `npm run build && npm test`.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
	buildPostBody,
	mediaTypeFor,
	selectNewEntries,
	toList,
	uploadFileName,
} = require('../dist/nodes/Postrippl/shared/helpers');

const base = {
	accountIds: ['acc_1'],
	caption: 'Hello',
	when: 'now',
	timezone: 'UTC',
	mediaUrls: [],
	platformCaptions: [],
	options: {},
};
const now = new Date('2026-12-24T00:00:00Z');

test('toList accepts arrays, commas and new lines', () => {
	assert.deepEqual(toList(['a', ' b ', '']), ['a', 'b']);
	assert.deepEqual(toList('a, b\nc'), ['a', 'b', 'c']);
	assert.deepEqual(toList(''), []);
	assert.deepEqual(toList(undefined), []);
});

test('publish now sends postNow and nothing it was not given', () => {
	assert.deepEqual(buildPostBody(base, now), {
		accountIds: ['acc_1'],
		caption: 'Hello',
		postNow: true,
	});
});

test('schedule sends an ISO date in the future, and refuses the past', () => {
	const body = buildPostBody(
		{ ...base, when: 'schedule', scheduledFor: '2026-12-25T09:00:00+07:00' },
		now,
	);
	assert.equal(body.scheduledFor, '2026-12-25T02:00:00.000Z');
	assert.equal(body.postNow, undefined);
	assert.throws(
		() => buildPostBody({ ...base, when: 'schedule', scheduledFor: '2026-12-01T00:00:00Z' }, now),
		/future/,
	);
	assert.throws(() => buildPostBody({ ...base, when: 'schedule' }, now), /Scheduled For/);
});

test('drafts may have no accounts; posts may not', () => {
	assert.deepEqual(buildPostBody({ ...base, accountIds: [], when: 'draft' }, now), {
		accountIds: [],
		caption: 'Hello',
		isDraft: true,
	});
	assert.throws(() => buildPostBody({ ...base, accountIds: [] }, now), /at least one account/);
});

test('media, per-account captions and platform options map to API fields', () => {
	const body = buildPostBody(
		{
			...base,
			mediaUrls: ['https://example.com/a.jpg'],
			platformCaptions: [
				{ accountId: 'acc_1', caption: 'For Instagram' },
				{ accountId: 'acc_2', caption: '' },
			],
			options: {
				pinterestBoardId: 'b1',
				pinterestTitle: 'Title',
				pinterestLink: 'https://example.com',
				tiktokPrivacy: 'SELF_ONLY',
				tiktokDrafts: true,
				binaryProperties: 'data',
			},
		},
		now,
	);
	assert.deepEqual(body, {
		accountIds: ['acc_1'],
		caption: 'Hello',
		postNow: true,
		mediaUrls: ['https://example.com/a.jpg'],
		platformCaptions: { acc_1: 'For Instagram' },
		pinterestBoardId: 'b1',
		pinterestTitle: 'Title',
		pinterestLink: 'https://example.com',
		tiktokPrivacy: 'SELF_ONLY',
		tiktokDrafts: true,
	});
});

test('more than 4 media files are refused', () => {
	assert.throws(
		() => buildPostBody({ ...base, mediaUrls: ['1', '2', '3', '4', '5'] }, now),
		/at most 4/,
	);
});

test('media types come from the declared type, else from the bytes', () => {
	const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]);
	const mp4 = Uint8Array.from(Buffer.from('\0\0\0\x18ftypisom', 'latin1'));
	assert.equal(mediaTypeFor('image/jpeg; charset=binary', png), 'image/jpeg');
	assert.equal(mediaTypeFor('application/octet-stream', png), 'image/png');
	assert.equal(mediaTypeFor(undefined, mp4), 'video/mp4');
	assert.equal(mediaTypeFor('text/plain', Uint8Array.from([1, 2, 3])), undefined);
	assert.equal(uploadFileName('photo.jpg', 'image/jpeg', 0), 'photo.jpg');
	assert.equal(uploadFileName('photo', 'image/png', 0), 'photo.png');
	assert.equal(uploadFileName(undefined, 'video/mp4', 1), 'n8n-2.mp4');
});

const entry = (id, updatedAt) => ({ id, updatedAt });

test('the trigger emits only entries it has not seen, oldest first', () => {
	const page = [
		entry('c', '2026-12-24T10:02:00.000Z'),
		entry('b', '2026-12-24T10:01:00.000Z'),
		entry('a', '2026-12-24T10:00:00.000Z'),
	];
	const first = selectNewEntries(page, {
		lastUpdatedAt: '2026-12-24T10:00:00.000Z',
		seenIds: ['a'],
	});
	assert.deepEqual(
		first.fresh.map((e) => e.id),
		['b', 'c'],
	);
	assert.deepEqual(first.state, { lastUpdatedAt: '2026-12-24T10:02:00.000Z', seenIds: ['c'] });

	const again = selectNewEntries(page, first.state);
	assert.deepEqual(again.fresh, []);
	assert.deepEqual(again.state, first.state);
});

test('the trigger keeps entries that share the newest timestamp', () => {
	const t = '2026-12-24T10:00:00.000Z';
	const first = selectNewEntries([entry('x', t)], { lastUpdatedAt: '2026-12-24T09:00:00.000Z' });
	assert.deepEqual(first.state.seenIds, ['x']);
	const second = selectNewEntries([entry('y', t), entry('x', t)], first.state);
	assert.deepEqual(
		second.fresh.map((e) => e.id),
		['y'],
	);
	assert.deepEqual(second.state.seenIds.sort(), ['x', 'y']);
});

test('the first poll marks the newest entry without emitting it later', () => {
	const { state } = selectNewEntries([entry('z', '2026-12-24T08:00:00.000Z')], {});
	assert.equal(state.lastUpdatedAt, '2026-12-24T08:00:00.000Z');
	assert.deepEqual(selectNewEntries([entry('z', '2026-12-24T08:00:00.000Z')], state).fresh, []);
});
