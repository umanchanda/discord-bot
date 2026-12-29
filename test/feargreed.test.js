const { test } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const { execute, fetchFearGreedMessage } = require('../commands/feargreed');

const now = Date.parse('2026-12-29T18:00:00Z');
const snapshot = {
    score: 52.2857142857143,
    rating: 'neutral',
    timestamp: '2026-12-28T23:59:42+00:00',
};

function mockFeeds(t, ...responses) {
    t.mock.method(console, 'warn', () => {});
    t.mock.method(Date, 'now', () => now);
    return t.mock.method(axios, 'get', async () => {
        const response = responses.shift();
        if (response instanceof Error) throw response;
        return { data: { fear_and_greed: response } };
    });
}

test('uses CNN directly and accepts a score of zero', async t => {
    const get = mockFeeds(t, { ...snapshot, score: 0, rating: 'extreme fear' });
    assert.equal(await fetchFearGreedMessage(),
        'CNN Fear & Greed Index: **0/100** — **Extreme Fear** (as of 2026-12-28)');
    assert.equal(get.mock.callCount(), 1);
    assert.equal(get.mock.calls[0].arguments[0], 'https://production.dataviz.cnn.io/index/fearandgreed/graphdata');
});

test('edits the deferred reply with a dated snapshot when CNN rejects the request', async t => {
    const get = mockFeeds(t, new Error('HTTP 418'), snapshot);
    const replies = [];
    await execute({
        deferReply: async () => replies.push('deferred'),
        editReply: async message => replies.push(message),
    });
    assert.deepEqual(replies, ['deferred', 'CNN Fear & Greed Index: **52/100** — **Neutral** (as of 2026-12-28)']);
    assert.equal(get.mock.callCount(), 2);
    assert.match(get.mock.calls[1].arguments[0], /^https:\/\/raw\.githubusercontent\.com\//);
});

for (const [problem, reading] of [
    ['missing score', { ...snapshot, score: null }],
    ['out-of-range score', { ...snapshot, score: 101 }],
    ['unknown label', { ...snapshot, rating: '@everyone' }],
    ['invalid date', { ...snapshot, timestamp: 'invalid' }],
    ['stale date', { ...snapshot, timestamp: '2026-12-20T22:00:00Z' }],
    ['future date', { ...snapshot, timestamp: '2026-12-30T22:00:00Z' }],
]) {
    test(`rejects invalid readings (${problem})`, async t => {
        const get = mockFeeds(t, reading, reading);
        assert.equal(await fetchFearGreedMessage(), null);
        assert.equal(get.mock.callCount(), 2);
    });
}

test('reports unavailable data when both feeds fail', async t => {
    mockFeeds(t, new Error('HTTP 418'), new Error('HTTP 503'));
    const replies = [];
    await execute({
        deferReply: async () => replies.push('deferred'),
        editReply: async message => replies.push(message),
    });
    assert.deepEqual(replies, ['deferred', 'No Fear & Greed data available right now.']);
});
