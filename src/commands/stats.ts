import { EmbedBuilder, SlashCommandBuilder } from 'discord.js'
import { getGitHubData } from '../services/github.js'
import { ticketManager } from '../services/tickets.js'

export default {
	data: new SlashCommandBuilder()
		.setName('stats')
		.setDescription('Show Void Presence server and release stats'),

	async execute(interaction: any) {
		await interaction.deferReply()

		const guild = interaction.guild
		const guildId = interaction.guildId

		const [{ version, downloads }, openTickets] = await Promise.all([
			getGitHubData(),
			Promise.resolve(ticketManager.openCount(guildId ?? undefined)),
		])

		const memberCount = guild?.memberCount ?? 0

		const embed = new EmbedBuilder()
			.setColor(0x0a0a0a)
			.setTitle('Void Presence stats')
			.addFields(
				{ name: 'Members', value: `${memberCount}`, inline: true },
				{ name: 'Version', value: `v${version}`, inline: true },
				{ name: 'Downloads', value: `${downloads.toLocaleString('en-US')}`, inline: true },
				{ name: 'Open tickets', value: `${openTickets}`, inline: true }
			)
			.setFooter({ text: 'Void Presence' })
			.setTimestamp()

		await interaction.editReply({ embeds: [embed] })
	},
}
