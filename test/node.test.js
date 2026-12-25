// Runs the built nodes against a stand-in for n8n's execution context.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { NodeApiError } = require('n8n-workflow');
const { Postrippl } = require('../dist/nodes/Postrippl/Postrippl.node');
const { PostripplTrigger } = require('../dist/nodes/PostripplTrigger/PostripplTrigger.node');

function context(
	params,
	{ responses = {}, binary = {}, mode = 'trigger', staticData = {}, timezone = 'UTC' } = {},
) {
	const calls = { api: [], raw: [] };
	const get = (name, fallback) => {
		if (name in params) return params[name];
		if (fallback !== undefined) return fallback;
		throw new Error(`Missing parameter ${name}`);
	};
	return {
		calls,
		getInputData: () => [{ json: {} }],
		getNodeParameter: (name, _i, fallback) =>
			typeof _i === 'number' || _i === undefined ? get(name, fallback) : get(name, _i),
		getNode: () => ({ name: 'Postrippl', type: 'n8n-nodes-postrippl.postrippl', typeVersion: 1 }),
		getMode: () => mode,
		getTimezone: () => timezone,
		getWorkflowStaticData: () => staticData,
		continueOnFail: () => false,
		helpers: {
			httpRequestWithAuthentication: async (credential, options) => {
				const url = String(options.url);
				calls.api.push({ credential, ...options, url });
				const key = `${options.method} ${url.replace('https://postrippl.com/api/v1', '')}`;
				const response = responses[key];
				if (typeof response === 'function') return response(options);
				if (response === undefined) throw new Error(`Unexpected request ${key}`);
				return response;
			},
			httpRequest: async (options) => {
				calls.raw.push(options);
				return '';
			},
			assertBinaryData: (_i, property) => {
				if (!binary[property]) throw new Error(`No binary data in ${property}`);
				return binary[property].meta;
			},
			getBinaryDataBuffer: async (_i, property) => binary[property].bytes,
			returnJsonArray: (items) => items.map((json) => ({ json })),
		},
	};
}

test('create post uploads a binary file, then posts its media URL', async () => {
	const ctx = context(
		{
			resource: 'post',
			operation: 'create',
			accountIds: ['acc_1', 'acc_2'],
			caption: 'Launch day',
			when: 'now',
			mediaUrls: 'https://example.com/a.jpg',
			additionalFields: { binaryProperties: 'data', tiktokPrivacy: 'SELF_ONLY' },
			'platformCaptions.captions': [{ accountId: 'acc_2', caption: 'On TikTok' }],
		},
		{
			binary: {
				data: {
					meta: { mimeType: 'image/png', fileName: 'shot.png' },
					bytes: Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]),
				},
			},
			responses: {
				'POST /media/uploads': {
					uploads: [
						{ uploadUrl: 'https://r2.example/put?sig=1', mediaUrl: 'https://cdn.example/m.png' },
					],
				},
				'POST /posts': (options) => ({ status: 'publishing', postId: 'sp_1', echo: options.body }),
			},
		},
	);

	const [[item]] = await new Postrippl().execute.call(ctx);

	assert.deepEqual(
		ctx.calls.api.map((c) => `${c.method} ${c.url}`),
		['POST https://postrippl.com/api/v1/media/uploads', 'POST https://postrippl.com/api/v1/posts'],
	);
	assert.ok(ctx.calls.api.every((c) => c.credential === 'postripplApi'));
	assert.deepEqual(ctx.calls.api[0].body, {
		files: [{ name: 'shot.png', type: 'image/png', size: 7 }],
	});

	// The file goes to storage with only its Content-Type: no credential.
	assert.equal(ctx.calls.raw.length, 1);
	assert.equal(ctx.calls.raw[0].method, 'PUT');
	assert.deepEqual(ctx.calls.raw[0].headers, { 'Content-Type': 'image/png' });

	assert.deepEqual(item.json.echo, {
		accountIds: ['acc_1', 'acc_2'],
		caption: 'Launch day',
		postNow: true,
		mediaUrls: ['https://example.com/a.jpg', 'https://cdn.example/m.png'],
		platformCaptions: { acc_2: 'On TikTok' },
		tiktokPrivacy: 'SELF_ONLY',
	});
	assert.equal(item.json.id, 'sp_1');
});

test('an invalid post is refused before any file is uploaded', async () => {
	const ctx = context(
		{
			resource: 'post',
			operation: 'create',
			accountIds: [],
			caption: 'x',
			when: 'now',
			mediaUrls: '',
			additionalFields: { binaryProperties: 'data' },
		},
		{ binary: { data: { meta: { mimeType: 'image/png' }, bytes: Buffer.from([1]) } } },
	);
	await assert.rejects(() => new Postrippl().execute.call(ctx), /at least one account/);
	assert.equal(ctx.calls.api.length, 0);
	assert.equal(ctx.calls.raw.length, 0);
});

test('get many posts follows the cursor until the limit', async () => {
	const pages = {
		undefined: { posts: [{ id: 'p1' }, { id: 'p2' }], nextCursor: 'c1' },
		c1: { posts: [{ id: 'p3' }], nextCursor: null },
	};
	const ctx = context(
		{ resource: 'post', operation: 'getAll', returnAll: true, filters: { status: 'failed' } },
		{ responses: { 'GET /posts': (options) => pages[String(options.qs.cursor)] } },
	);
	const [items] = await new Postrippl().execute.call(ctx);
	assert.deepEqual(
		items.map((i) => i.json.id),
		['p1', 'p2', 'p3'],
	);
	assert.equal(ctx.calls.api[0].qs.filter, 'failed');
	assert.equal(ctx.calls.api[1].qs.cursor, 'c1');
});

test('get and delete put the post id in the path', async () => {
	const ctx = context(
		{ resource: 'post', operation: 'delete', postId: 'sp/1?x' },
		{ responses: { 'DELETE /posts/sp%2F1%3Fx': { success: true } } },
	);
	const [[item]] = await new Postrippl().execute.call(ctx);
	assert.equal(item.json.deleted, true);
});

// n8n reads the status off an error by this class name.
class AxiosError extends Error {}

// What n8n's httpRequestWithAuthentication throws when the API refuses a request: a
// NodeApiError around the HTTP client's error, never that error itself.
function refusedByApi(status, message) {
	const error = new AxiosError(`Request failed with status code ${status}`);
	error.response = { status, data: { error: message } };
	return new NodeApiError({ name: 'Postrippl' }, error);
}

for (const [status, message, description] of [
	[400, 'Caption too long for X.', undefined],
	[404, 'Post not found.', undefined],
	[401, 'Invalid API key.', /Create a new API key in Postrippl/],
]) {
	test(`a ${status} shows Postrippl's own explanation`, async () => {
		const ctx = context(
			{ resource: 'post', operation: 'get', postId: 'p1' },
			{
				responses: {
					'GET /posts/p1': () => {
						throw refusedByApi(status, message);
					},
				},
			},
		);
		await assert.rejects(
			() => new Postrippl().execute.call(ctx),
			(error) => {
				assert.equal(error.message, message);
				if (description) assert.match(error.description, description);
				else assert.equal(error.description, undefined);
				assert.equal(error.context.itemIndex, 0);
				return true;
			},
		);
	});
}

test('the trigger marks a start point, then emits only new results', async () => {
	const staticData = {};
	let entries = [{ id: 'e1', platform: 'x', updatedAt: '2026-12-24T10:00:00.000Z' }];
	const responses = { 'GET /entries': () => ({ entries, nextCursor: null }) };
	const trigger = new PostripplTrigger();
	const params = { event: 'published' };

	assert.equal(await trigger.poll.call(context(params, { responses, staticData })), null);
	assert.equal(staticData.lastUpdatedAt, '2026-12-24T10:00:00.000Z');
	assert.equal(await trigger.poll.call(context(params, { responses, staticData })), null);

	entries = [{ id: 'e2', platform: 'tiktok', updatedAt: '2026-12-24T10:05:00.000Z' }, ...entries];
	const ctx = context(params, { responses, staticData });
	const result = await trigger.poll.call(ctx);
	assert.deepEqual(
		result[0].map((i) => [i.json.id, i.json.platformName]),
		[['e2', 'TikTok']],
	);
	assert.equal(ctx.calls.api[0].qs.status, 'published');
});

test('a manual test run returns the latest result', async () => {
	const responses = {
		'GET /entries': {
			entries: [{ id: 'e9', platform: 'bluesky', updatedAt: '2026-12-24T10:00:00.000Z' }],
		},
	};
	const result = await new PostripplTrigger().poll.call(
		context({ event: 'failed' }, { responses, mode: 'manual' }),
	);
	assert.equal(result[0][0].json.id, 'e9');
});

test("create post reads the picked time in the workflow's time zone", async () => {
	const year = new Date().getUTCFullYear() + 1;
	const ctx = context(
		{
			resource: 'post',
			operation: 'create',
			accountIds: ['acc_1'],
			caption: 'Morning',
			when: 'schedule',
			scheduledFor: `${year}-01-05T09:00:00`,
			mediaUrls: '',
			additionalFields: {},
		},
		{
			timezone: 'Asia/Bangkok',
			responses: { 'POST /posts': { status: 'scheduled', postId: 'sp_2' } },
		},
	);
	await new Postrippl().execute.call(ctx);
	assert.equal(ctx.calls.api[0].body.scheduledFor, `${year}-01-05T02:00:00.000Z`);
});
