import {
	ButtonBuilder,
	ButtonInteraction,
	ButtonStyle,
	Client,
	ContainerBuilder,
	MediaGalleryBuilder,
	MediaGalleryItemBuilder,
	MessageFlags,
	SectionBuilder,
	SeparatorBuilder,
	SeparatorSpacingSize,
	TextChannel,
	TextDisplayBuilder,
} from 'discord.js'
import { verifyRegisteredMember, type VerifyResult } from './redis.js'

const COLOR = 0x0f1011

const text = (content: string) => new TextDisplayBuilder().setContent(content)

const divider = () => new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true)

export async function setupRules(client: Client<true>) {
	if (!process.env.RULES_CHANNEL) return

	const channel = await client.channels.fetch(process.env.RULES_CHANNEL).catch(() => null)
	if (!channel || !(channel instanceof TextChannel)) return

	const messages = await channel.messages.fetch({ limit: 20 })
	const botMessages = messages.filter(m => m.author.id === client.user.id)
	for (const msg of botMessages.values()) {
		await msg.delete().catch(() => null)
	}

	const welcome = new ContainerBuilder()
		.setAccentColor(COLOR)
		.addTextDisplayComponents(text('## Welcome to the Void Presence community'))
		.addSeparatorComponents(divider())
		.addTextDisplayComponents(
			text(
				'**Advanced Discord Rich Presence manager**\n-# Custom profiles, status cycles, images, buttons and automatic media detection'
			)
		)
		.addMediaGalleryComponents(
			new MediaGalleryBuilder().addItems(
				new MediaGalleryItemBuilder().setURL(
					'https://raw.githubusercontent.com/Devollox/void-web/main/public/preview.png'
				)
			)
		)
		.addSeparatorComponents(divider())
		.addTextDisplayComponents(text('-# voidpresence.com'))

	await channel.send({ components: [welcome], flags: MessageFlags.IsComponentsV2 })
	await new Promise(r => setTimeout(r, 500))

	const ruleItems: [string, string][] = [
		['Be respectful', 'No harassment, discrimination or personal attacks'],
		['No spam', 'No self-promotion or unsolicited DMs'],
		['Stay on topic', 'Keep discussions relevant to the channel'],
		['No piracy', 'No cracks or illegal content of any kind'],
		[
			"Follow Discord's rules",
			'[Terms of Service](https://discord.com/terms) and [Community Guidelines](https://discord.com/guidelines)',
		],
		['English only', 'In public channels'],
	]

	const rules = new ContainerBuilder()
		.setAccentColor(COLOR)
		.addTextDisplayComponents(text('## Rules'))

	for (const [title, description] of ruleItems) {
		rules
			.addSeparatorComponents(divider())
			.addTextDisplayComponents(text(`**${title}**\n-# ${description}`))
	}

	await channel.send({ components: [rules], flags: MessageFlags.IsComponentsV2 })
	await new Promise(r => setTimeout(r, 500))

	const support = process.env.TICKETS_CHANNEL
		? `  ·  Support <#${process.env.TICKETS_CHANNEL}>`
		: ''

	const acceptSection = new SectionBuilder()
		.addTextDisplayComponents(text('**Accept rules**\n-# Enter the server'))
		.setButtonAccessory(
			new ButtonBuilder()
				.setCustomId('accept_rules')
				.setLabel('Accept')
				.setStyle(ButtonStyle.Secondary)
		)

	const verifySection = new SectionBuilder()
		.addTextDisplayComponents(
			text(
				'**Verify account**\n-# Unlock the general chat. Sign in with Discord on voidpresence.com first'
			)
		)
		.setButtonAccessory(
			new ButtonBuilder()
				.setCustomId('verify_account')
				.setLabel('Verify')
				.setStyle(ButtonStyle.Primary)
		)

	const access = new ContainerBuilder()
		.setAccentColor(COLOR)
		.addTextDisplayComponents(text('## Access'))
		.addSeparatorComponents(divider())
		.addSectionComponents(acceptSection)
		.addSeparatorComponents(divider())
		.addSectionComponents(verifySection)
		.addSeparatorComponents(divider())
		.addTextDisplayComponents(
			text(
				`-# [Download](https://voidpresence.com/download)  ·  [Website](https://voidpresence.com)  ·  [GitHub](https://github.com/Devollox/void-presence)${support}`
			)
		)

	await channel.send({ components: [access], flags: MessageFlags.IsComponentsV2 })
}

export async function handleAcceptRules(interaction: ButtonInteraction) {
	const member = interaction.member
	if (!member || !interaction.guild) {
		await interaction.reply({
			content: 'Could not find your member data.',
			flags: MessageFlags.Ephemeral,
		})
		return
	}

	const startRole = process.env.START_DISCORD_ROLE
	const userRole = process.env.USERS_DISCORD_ROLE

	if (!startRole || !userRole) {
		await interaction.reply({ content: 'Role configuration error.', flags: MessageFlags.Ephemeral })
		return
	}

	try {
		const guildMember = await interaction.guild.members.fetch(interaction.user.id)

		if (guildMember.roles.cache.has(userRole)) {
			await interaction.reply({
				content: 'You already have access.',
				flags: MessageFlags.Ephemeral,
			})
			return
		}

		await guildMember.roles.remove(startRole).catch(() => null)
		await guildMember.roles.add(userRole)

		await interaction.reply({
			content: 'Welcome! You now have access to the server.',
			flags: MessageFlags.Ephemeral,
		})
	} catch (err) {
		console.error('Error handling accept_rules:', err)
		await interaction.reply({
			content: 'Something went wrong. Please try again.',
			flags: MessageFlags.Ephemeral,
		})
	}
}

const verifyMessages: Record<VerifyResult, string> = {
	ok: 'Account verified. The general chat is now unlocked.',
	already: 'Your account is already verified.',
	not_found:
		'No linked account found. Sign in with Discord on https://voidpresence.com, then press Verify again.',
	no_config: 'Role configuration error.',
}

export async function handleVerifyAccount(interaction: ButtonInteraction) {
	if (!interaction.guild) return

	await interaction.deferReply({ flags: MessageFlags.Ephemeral })

	try {
		const member = await interaction.guild.members.fetch(interaction.user.id)
		const result: VerifyResult = await verifyRegisteredMember(member)

		await interaction.editReply(verifyMessages[result])
	} catch (err) {
		console.error('Error handling verify_account:', err)
		await interaction.editReply('Something went wrong. Please try again.')
	}
}
