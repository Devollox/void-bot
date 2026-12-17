import {
	ButtonInteraction,
	ChatInputCommandInteraction,
	Events,
	Interaction,
	MessageFlags,
} from 'discord.js'
import { handleAcceptRules, handleVerifyAccount } from '../services/rules.js'
import { ticketManager } from '../services/tickets.js'

export default {
	name: Events.InteractionCreate,
	async execute(interaction: Interaction) {
		if (interaction.isChatInputCommand()) {
			const commandInteraction = interaction as ChatInputCommandInteraction
			const command = (interaction.client as any).commands?.get(commandInteraction.commandName)
			if (!command) return
			try {
				await command.execute(commandInteraction)
			} catch (error) {
				console.error(error)
				if (commandInteraction.deferred || commandInteraction.replied) {
					await commandInteraction.editReply({ content: 'An error occurred.' })
				} else {
					await commandInteraction.reply({
						content: 'An error occurred.',
						flags: MessageFlags.Ephemeral,
					})
				}
			}
			return
		}

		if (!interaction.isButton()) return

		const buttonInteraction = interaction as ButtonInteraction

		if (buttonInteraction.customId === 'accept_rules') {
			await handleAcceptRules(buttonInteraction)
			return
		}

		if (buttonInteraction.customId === 'verify_account') {
			await handleVerifyAccount(buttonInteraction)
			return
		}

		if (buttonInteraction.customId === 'create_ticket') {
			if (!buttonInteraction.inGuild()) return

			const member = await buttonInteraction.guild?.members.fetch(buttonInteraction.user.id)

			if (!member) return

			const existingChannelId = ticketManager.getTicketChannelId(
				buttonInteraction.guildId,
				member.id
			)

			if (existingChannelId) {
				await buttonInteraction.reply({
					content: `You already have an open ticket: <#${existingChannelId}>`,
					flags: MessageFlags.Ephemeral,
				})
				return
			}

			await buttonInteraction.deferReply({ flags: MessageFlags.Ephemeral })

			try {
				const channelId = await ticketManager.createTicket(buttonInteraction.client, member)

				if (!channelId) {
					await buttonInteraction.editReply({
						content: 'Failed to create a ticket. Please try again later.',
					})
					return
				}

				await buttonInteraction.editReply({
					content: `Ticket created: <#${channelId}>`,
				})

				await ticketManager.sendTicketWelcomeMessage(channelId, member)
			} catch (error) {
				console.error('Ticket creation error:', error)

				await buttonInteraction.editReply({
					content: 'Failed to create a ticket. Please try again later.',
				})
			}

			return
		}

		if (buttonInteraction.customId === 'close_ticket') {
			await buttonInteraction.deferReply({ flags: MessageFlags.Ephemeral })

			if (!ticketManager.isTicketChannel(buttonInteraction.channelId)) {
				await interaction.editReply({ content: 'This channel is not a ticket.' })
				return
			}

			await interaction.editReply({ content: 'Closing ticket…' })

			await ticketManager.closeTicket(
				buttonInteraction.client,
				buttonInteraction.channelId,
				buttonInteraction.user.id
			)
		}
	},
}
