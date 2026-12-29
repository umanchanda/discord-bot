const { SlashCommandBuilder } = require('@discordjs/builders');
const axios = require('axios');

const feeds = [
    'https://production.dataviz.cnn.io/index/fearandgreed/graphdata',
    // CNN can return HTTP 418 to bots. This daily snapshot uses the same schema.
    'https://raw.githubusercontent.com/whit3rabbit/fear-greed-data/main/json/cnn_output.json',
];
const ratings = ['Extreme Fear', 'Fear', 'Neutral', 'Greed', 'Extreme Greed'];
const maxAgeMs = 5 * 24 * 60 * 60 * 1000; // Allow for long market weekends.

function formatReading(reading) {
    const { score, rating, timestamp } = reading ?? {};
    if (!Number.isFinite(score) || score < 0 || score > 100) return null;
    const label = ratings.find(name => name.toLowerCase() === rating);
    if (!label || typeof timestamp !== 'string') return null;

    const time = Date.parse(timestamp);
    const age = Date.now() - time;
    if (!Number.isFinite(time) || age < 0 || age > maxAgeMs) return null;

    const date = new Date(time).toISOString().slice(0, 10);
    return `CNN Fear & Greed Index: **${Math.round(score)}/100** — **${label}** (as of ${date})`;
}

async function fetchFearGreedMessage() {
    for (const url of feeds) {
        try {
            const { data } = await axios.get(url, { timeout: 5000, maxContentLength: 5_000_000 });
            const message = formatReading(data?.fear_and_greed);
            if (message) return message;
        } catch (err) {
            console.warn('Fear & Greed fetch failed:', url, err.response?.status ?? err.code);
        }
    }
    return null;
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('feargreed')
        .setDescription('Get the current CNN Fear & Greed Index'),
    fetchFearGreedMessage,
    async execute(interaction) {
        await interaction.deferReply();
        const msg = await fetchFearGreedMessage();
        return interaction.editReply(msg ?? 'No Fear & Greed data available right now.');
    },
};
