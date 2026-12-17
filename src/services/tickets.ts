import {
	ButtonBuilder,
	ButtonStyle,
	ChannelType,
	Client,
	ContainerBuilder,
	GuildMember,
	MessageFlags,
	PermissionFlagsBits,
	SectionBuilder,
	SeparatorBuilder,
	SeparatorSpacingSize,
	TextChannel,
	TextDisplayBuilder,
} from 'discord.js'
import { ticketStore } from './database.js'

const COLOR = 0x0f1011

const text = (content: string) => new TextDisplayBuilder().setContent(content)

const divider = () => new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true)

export class TicketManager {
	async setupTicketChannel(client: Client<true>) {
		if (!process.env.TICKETS_CHANNEL) return

		const channel = await client.channels.fetch(process.env.TICKETS_CHANNEL).catch(() => null)

		if (!channel || !(channel instanceof TextChannel)) return

		const messages = await channel.messages.fetch({ limit: 10 })
		const existing = messages.filter(message => message.author.id === client.user.id)

		for (const message of existing.values()) {
			await message.delete().catch(() => null)
		}

		const openSection = new SectionBuilder()
			.addTextDisplayComponents(text('**Open a ticket**\n-# One ticket per issue. Be descriptive'))
			.setButtonAccessory(
				new ButtonBuilder()
					.setCustomId('create_ticket')
					.setLabel('Open')
					.setStyle(ButtonStyle.Secondary)
			)

		const container = new ContainerBuilder()
			.setAccentColor(COLOR)
			.addTextDisplayComponents(text('## Support'))
			.addSeparatorComponents(divider())
			.addTextDisplayComponents(
				text(
					'**Need help with Void Presence?**\n-# Open a ticket and our team will assist you. We typically respond within 24 hours'
				)
			)
			.addSeparatorComponents(divider())
			.addTextDisplayComponents(
				text(
					'**Check first**\n-# [Documentation](https://voidpresence.com/docs)  ·  [GitHub Issues](https://github.com/Devollox/void-presence/issues)  ·  [FAQ](https://voidpresence.com)'
				)
			)
			.addSeparatorComponents(divider())
			.addSectionComponents(openSection)

		await channel.send({
			components: [container],
			flags: MessageFlags.IsComponentsV2,
		})
	}

	async loadTickets(client: Client<true>) {
		await ticketStore.load()

		const guild = client.guilds.cache.first()
		if (!guild) return

		const channels = await guild.channels.fetch()

		const channelIds = new Set(channels.map(channel => channel?.id).filter(Boolean) as string[])

		await ticketStore.cleanup(channelIds)
	}

	async createTicket(client: Client<true>, member: GuildMember) {
		if (!member.guild) return null

		const existing = ticketStore.getOpenTicket(member.guild.id, member.id)

		if (existing) {
			return existing.channelId
		}

		const modRole = process.env.MOD_DISCORD_ROLE
		const devRole = process.env.DEV_DISCORD_ROLE

		const channel = await member.guild.channels.create({
			name: `ticket-${member.user.username}`,
			type: ChannelType.GuildText,
			parent: process.env.TICKETS_CATEGORY,
			permissionOverwrites: [
				{
					id: member.guild.id,
					deny: [PermissionFlagsBits.ViewChannel],
				},
				{
					id: member.id,
					allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
				},
				...(modRole
					? [
							{
								id: modRole,
								allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
							},
						]
					: []),
				...(devRole
					? [
							{
								id: devRole,
								allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
							},
						]
					: []),
			],
		})

		await ticketStore.create({
			guildId: member.guild.id,
			userId: member.id,
			channelId: channel.id,
		})

		return channel.id
	}

	async sendTicketWelcomeMessage(channelId: string, member: GuildMember) {
		const channel = await member.guild.channels.fetch(channelId).catch(() => null)

		if (!channel || !(channel instanceof TextChannel)) return

		const modRole = process.env.MOD_DISCORD_ROLE
		const devRole = process.env.DEV_DISCORD_ROLE

		const mentions = [devRole ? `<@&${devRole}>` : null, modRole ? `<@&${modRole}>` : null]
			.filter(Boolean)
			.join(' ')

		const closeSection = new SectionBuilder()
			.addTextDisplayComponents(text('**Resolved?**\n-# Closing deletes this channel'))
			.setButtonAccessory(
				new ButtonBuilder()
					.setCustomId('close_ticket')
					.setLabel('Close')
					.setStyle(ButtonStyle.Danger)
			)

		const container = new ContainerBuilder()
			.setAccentColor(COLOR)
			.addTextDisplayComponents(text(`## Support ticket${mentions ? `\n-# ${mentions}` : ''}`))
			.addSeparatorComponents(divider())
			.addTextDisplayComponents(
				text(
					`**Hey ${member}, thanks for reaching out**\n-# A team member will be with you shortly`
				)
			)
			.addSeparatorComponents(divider())
			.addTextDisplayComponents(
				text(
					[
						'**What are you trying to do?**\n-# Your goal or the feature you use',
						'**What is happening instead?**\n-# The result you get',
						'**Any errors or screenshots?**\n-# Attach them to your message',
					].join('\n\n')
				)
			)
			.addSeparatorComponents(divider())
			.addSectionComponents(closeSection)
			.addTextDisplayComponents(
				text(`-# Opened by ${member.user.username}  ·  <t:${Math.floor(Date.now() / 1000)}:R>`)
			)

		await channel.send({
			components: [container],
			flags: MessageFlags.IsComponentsV2,
		})
	}

	async closeTicket(client: Client<true>, channelId: string, closedBy: string) {
		const channel = await client.channels.fetch(channelId).catch(() => null)

		if (!channel || !(channel instanceof TextChannel)) return

		await ticketStore.close(channelId)

		const container = new ContainerBuilder()
			.setAccentColor(COLOR)
			.addTextDisplayComponents(
				text(
					`**Ticket closed**\n-# Closed by <@${closedBy}>. This channel will be deleted in 5 seconds`
				)
			)

		await channel.send({
			components: [container],
			flags: MessageFlags.IsComponentsV2,
		})

		await new Promise(resolve => setTimeout(resolve, 5000))

		await channel.delete().catch(() => null)
	}

	isOpen(guildId: string, userId: string) {
		return Boolean(ticketStore.getOpenTicket(guildId, userId))
	}

	isTicketChannel(channelId: string) {
		return ticketStore.isTicketChannel(channelId)
	}

	getTicketChannelId(guildId: string, userId: string) {
		return ticketStore.getOpenTicket(guildId, userId)?.channelId ?? null
	}

	async updateOpenTicketsChannel(client: Client<true>) {
		if (!process.env.OPEN_TICKETS_VOICE_CHANNEL || !process.env.TICKETS_CATEGORY) return

		const voiceChannel = await client.channels
			.fetch(process.env.OPEN_TICKETS_VOICE_CHANNEL)
			.catch(() => null)

		if (!voiceChannel || voiceChannel.type !== ChannelType.GuildVoice) return

		const category = await client.channels.fetch(process.env.TICKETS_CATEGORY).catch(() => null)

		let ticketsCount = 0

		if (category && category.type === ChannelType.GuildCategory) {
			ticketsCount = category.children.cache.filter(child => child.id !== voiceChannel.id).size
		}

		await voiceChannel.setName(`open tickets: ${ticketsCount - 1}`).catch(() => null)
	}
}

export const ticketManager = new TicketManager()
