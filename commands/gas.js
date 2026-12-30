const { SlashCommandBuilder } = require('@discordjs/builders');
const axios = require('axios');

function stateGasMessage(html, state) {
    const query = state.trim().replace(/\s+/g, ' ').toUpperCase();
    let foundStates = false;
    // Keep each lookup within one row so a missing price can't select the next state.
    for (const [row] of html.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)) {
        const link = row.match(/[?&]state=([A-Z]{2})["'][^>]*>\s*([a-z ]+?)\s*<\/a>/i);
        if (!link) continue;
        foundStates = true;
        const [, code, name] = link;
        if (query !== code.toUpperCase() && query !== name.toUpperCase()) continue;

        const price = row.match(/<td\b[^>]*\bclass=["']regular["'][^>]*>\s*\$(\d+\.\d+)\s*<\/td>/i);
        return price ? `AAA ${name} Average Gas Price: **$${price[1]}/gallon**` : null;
    }
    return foundStates ? 'State not found. Enter a state name or two-letter code, like Illinois or IL.' : null;
}

async function fetchGasMessage(state) {
    const url = state == null ? 'https://gasprices.aaa.com/' : 'https://gasprices.aaa.com/state-gas-price-averages/';
    const { data: html } = await axios.get(url, {
        timeout: 15000,
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.5',
            'Accept-Encoding': 'gzip, deflate, br',
            'Connection': 'keep-alive',
        },
    });
    if (typeof html !== 'string') return null;
    if (state != null) return stateGasMessage(html, state);

    const match = html.match(/National Average[\s\S]*?\$(\d+\.\d+)/);
    if (!match) return null;
    return `AAA National Average Gas Price: **$${match[1]}/gallon**`;
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('gas')
        .setDescription('Get the AAA average price of regular gas nationwide or by state')
        .addStringOption(option => option
            .setName('state')
            .setDescription('U.S. state name or two-letter code (e.g. Illinois or IL)')
            .setRequired(false)),
    fetchGasMessage,
    async execute(interaction) {
        await interaction.deferReply();
        try {
            const msg = await fetchGasMessage(interaction.options.getString('state'));
            if (!msg) return interaction.editReply('No gas price data available right now.');
            return interaction.editReply(msg);
        } catch (err) {
            console.error('Gas command error:', err);
            try { await interaction.editReply('Failed to fetch gas price.'); } catch (e) {}
        }
    },
};
