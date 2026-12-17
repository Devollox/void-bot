import { Redis } from '@upstash/redis'
import { Client, GuildMember } from 'discord.js'

export const redis = new Redis({
	url: process.env.UPSTASH_REDIS_URL!,
	token: process.env.UPSTASH_REDIS_TOKEN!,
})

export type VerifyResult = 'ok' | 'already' | 'not_found' | 'no_config'

export async function verifyRegisteredMember(member: GuildMember): Promise<VerifyResult> {
	const registeredRole = process.env.REGISTERED_DISCORD_ROLE
	if (!registeredRole) return 'no_config'

	if (member.roles.cache.has(registeredRole)) return 'already'

	const registered = await redis.exists(`user:account:discord:${member.user.id}`)
	if (!registered) return 'not_found'

	await member.roles.add(registeredRole)
	return 'ok'
}

export async function syncRegisteredUsers(client: Client<true>) {
	const guild = client.guilds.cache.first()
	const registeredRole = process.env.REGISTERED_DISCORD_ROLE
	if (!guild || !registeredRole) return

	const members = await guild.members.fetch()
	const list = [...members.values()].filter(m => !m.user.bot && !m.roles.cache.has(registeredRole))
	if (!list.length) return

	const pipe = redis.pipeline()
	list.forEach(m => pipe.exists(`user:account:discord:${m.user.id}`))
	const results = await pipe.exec<number[]>()

	for (let i = 0; i < list.length; i++) {
		if (results[i]) await list[i].roles.add(registeredRole).catch(() => null)
	}
}
