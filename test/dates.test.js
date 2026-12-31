const { test } = require('node:test');
const assert = require('node:assert/strict');
const { toDate } = require('../dist/nodes/Postrippl/shared/dates');

const iso = (value, zone) => toDate(value, zone).toISOString();

test("a date without a zone is a clock time in the workflow's zone", () => {
	assert.equal(iso('2026-12-25T09:00:00', 'Asia/Bangkok'), '2026-12-25T02:00:00.000Z');
	assert.equal(iso('2026-12-25 09:00', 'America/New_York'), '2026-12-25T14:00:00.000Z');
	assert.equal(iso('2026-12-25T09:00:00.000', 'UTC'), '2026-12-25T09:00:00.000Z');
	assert.equal(iso('2026-12-25', 'Asia/Bangkok'), '2026-12-24T17:00:00.000Z');
});

test('summer time counts, also on the day the clocks change', () => {
	assert.equal(iso('2026-07-01T09:00:00', 'Europe/Paris'), '2026-07-01T07:00:00.000Z');
	assert.equal(iso('2026-03-29T01:30:00', 'Europe/Paris'), '2026-03-29T00:30:00.000Z');
	assert.equal(iso('2026-03-29T03:30:00', 'Europe/Paris'), '2026-03-29T01:30:00.000Z');
	assert.equal(iso('2026-11-01T09:00:00', 'America/New_York'), '2026-11-01T14:00:00.000Z');
});

test('a date that says its own zone keeps it', () => {
	assert.equal(iso('2026-12-25T09:00:00+07:00', 'America/New_York'), '2026-12-25T02:00:00.000Z');
	assert.equal(iso('2026-12-25T09:00:00Z', 'Asia/Bangkok'), '2026-12-25T09:00:00.000Z');
	// {{ $now }} gives an object that holds the moment, not text
	const moment = { valueOf: () => Date.UTC(2026, 11, 25) };
	assert.equal(iso(moment, 'Asia/Bangkok'), '2026-12-25T00:00:00.000Z');
});

test('text that is no date stays invalid', () => {
	assert.ok(Number.isNaN(toDate('soon', 'UTC').getTime()));
	assert.ok(Number.isNaN(toDate('2026-13-45T09:00:00', 'UTC').getTime()));
});
