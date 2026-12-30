const { test } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const { data, execute, fetchGasMessage } = require('../commands/gas');

const page = `
    <p>AAA National Average $3.2500</p>
    <table>
        <tr>
            <td><a href="https://gasprices.aaa.com?state=IL"> Illinois </a></td>
            <td class="regular" style="display: table-cell;">$3.5100 </td>
            <td class="premium">$4.0000</td>
        </tr>
        <tr>
            <td><a href="https://gasprices.aaa.com?state=IN">Indiana</a></td>
            <td class="regular">N/A</td>
            <td class="diesel">$4.3200</td>
        </tr>
        <tr>
            <td><a href="https://gasprices.aaa.com?state=NY">New York</a></td>
            <td class="regular">$3.6100</td>
        </tr>
    </table>`;

async function runGas(state) {
    const replies = [];
    await execute({
        options: { getString: name => {
            assert.equal(name, 'state');
            return state;
        } },
        deferReply: async () => replies.push('deferred'),
        editReply: async message => replies.push(message),
    });
    assert.equal(replies[0], 'deferred');
    assert.equal(replies.length, 2);
    return replies[1];
}

test('state is optional and omitting it preserves the national average', async t => {
    const option = data.toJSON().options.find(o => o.name === 'state');
    assert.equal(option.required, false);
    const get = t.mock.method(axios, 'get', async () => ({ data: page }));
    assert.equal(await runGas(null), 'AAA National Average Gas Price: **$3.2500/gallon**');
    assert.equal(get.mock.calls[0].arguments[0], 'https://gasprices.aaa.com/');
});

test('matches state names and codes and selects regular gas from the requested row', async t => {
    const get = t.mock.method(axios, 'get', async () => ({ data: page }));
    const illinois = 'AAA Illinois Average Gas Price: **$3.5100/gallon**';
    assert.equal(await runGas(' il '), illinois);
    assert.equal(await runGas('Illinois'), illinois);
    assert.equal(await runGas('NeW  york'), 'AAA New York Average Gas Price: **$3.6100/gallon**');
    assert.equal(get.mock.calls[0].arguments[0], 'https://gasprices.aaa.com/state-gas-price-averages/');
});

test('unknown states receive usage guidance instead of a price', async t => {
    t.mock.method(axios, 'get', async () => ({ data: page }));
    assert.match(await runGas('York'), /state name or two-letter code/);
});

test('missing regular prices and missing tables never fall back to another price', async t => {
    t.mock.method(axios, 'get', async () => ({ data: page }));
    assert.equal(await runGas('IN'), 'No gas price data available right now.');
    axios.get.mock.mockImplementation(async () => ({ data: 'AAA National Average $3.2500' }));
    assert.equal(await fetchGasMessage('IN'), null);
});
