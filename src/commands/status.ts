import { EmbedBuilder, SlashCommandBuilder } from 'discord.js'
import { checkBot, checkWebhook } from '../services/health.js'

export default {
	data: new SlashCommandBuilder()
		.setName('status')
		.setDescription('Check current status of all Void Presence services'),

	async execute(interaction: any) {
		await interaction.deferReply()

		const [webhook, bot] = await Promise.all([checkWebhook(), checkBot(interaction.client)])

		const statusLine = (ok: boolean, latency: number) =>
			ok ? `Operational • ${latency}ms` : 'Down'

		const allOk = webhook.ok && bot.ok

		const embed = new EmbedBuilder()
			.setColor(allOk ? 0x22c55e : 0xef4444)
			.setTitle('Service status')
			.addFields(
				{ name: 'Webhook Service', value: statusLine(webhook.ok, webhook.latency), inline: false },
				{ name: 'Discord Bot', value: statusLine(bot.ok, bot.latency), inline: false }
			)
			.setFooter({ text: 'status.voidpresence.com' })
			.setTimestamp()

		await interaction.editReply({ embeds: [embed] })
	},
}
