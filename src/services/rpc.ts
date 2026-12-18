import { ActivityType, Client } from 'discord.js'
import { getGitHubData } from './github.js'
import { refreshWebhookHealth, webhookIsHealthy } from './health.js'

interface Activity {
	name: string
	type: ActivityType
}

type ActivityFactory = (client: Client<true>) => Promise<Activity | null> | Activity | null

const INTERVAL_MS = 45000

let timer: NodeJS.Timeout | null = null
let startedAt = 0
let order: number[] = []
let cursor = 0

const staticActivities: Activity[] = [
	{ name: 'Looks into the Void', type: ActivityType.Watching },
	{ name: 'The silence between stars', type: ActivityType.Listening },
	{ name: 'Echoes from the Void', type: ActivityType.Listening },
	{ name: 'Shadows drift by', type: ActivityType.Watching },
	{ name: 'In the Void', type: ActivityType.Playing },
	{ name: 'Who stares back', type: ActivityType.Competing },
	{ name: 'Void Presence • custom statuses', type: ActivityType.Playing },
	{ name: 'Automatic media detection', type: ActivityType.Watching },
	{ name: 'Rich presence, your rules', type: ActivityType.Playing },
]

const liveFactories: ActivityFactory[] = [
	async () => {
		const { version } = await getGitHubData()
		return version === '0.0.0'
			? null
			: { name: `Void Presence ${version} in the wild`, type: ActivityType.Playing }
	},
	async () => {
		const { downloads } = await getGitHubData()
		if (downloads <= 0) return null
		const formatted = downloads.toLocaleString('en-US')
		return { name: `Downloaded ${formatted} times and counting`, type: ActivityType.Watching }
	},
	client => {
		const guild = client.guilds.cache.first()
		const memberCount = guild?.memberCount ?? 0
		if (memberCount <= 0) return null
		return {
			name: `${memberCount.toLocaleString('en-US')} souls in the Void`,
			type: ActivityType.Watching,
		}
	},
	() => {
		const uptime = formatUptime(Date.now() - startedAt)
		return { name: `Online for ${uptime} without a crash`, type: ActivityType.Playing }
	},
]

const factories: ActivityFactory[] = [
	...staticActivities.map(activity => () => activity),
	...liveFactories,
]

function shuffleOrder() {
	order = factories.map((_, i) => i)

	for (let i = order.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1))
		;[order[i], order[j]] = [order[j], order[i]]
	}
}

function formatUptime(ms: number): string {
	const minutes = Math.floor(ms / 60_000)
	const days = Math.floor(minutes / 1440)
	const hours = Math.floor((minutes % 1440) / 60)

	if (days > 0) return `${days}d ${hours}h`
	if (hours > 0) return `${hours}h ${minutes % 60}m`
	return `${minutes}m`
}

async function pickActivity(client: Client<true>): Promise<Activity | null> {
	for (let attempt = 0; attempt < factories.length; attempt++) {
		const factory = factories[order[cursor % order.length]]
		cursor = (cursor + 1) % order.length

		const activity = await factory(client)

		if (activity) return activity
	}

	return null
}

async function tick(client: Client<true>) {
	try {
		const webhook = await refreshWebhookHealth()

		if (!webhookIsHealthy()) {
			await client.user.setPresence({
				activities: [{ name: 'Investigating an incident', type: ActivityType.Watching }],
				status: 'dnd',
			})
			return
		}

		const activity = await pickActivity(client)

		await client.user.setPresence({
			activities: activity ? [activity] : [{ name: 'In the Void', type: ActivityType.Playing }],
			status: 'online',
		})
	} catch (err) {
		console.error('[rpc] failed to update presence:', err)

		client.user.setPresence({
			activities: [{ name: 'In the Void', type: ActivityType.Playing }],
			status: 'online',
		})
	}
}

export function updateRPC(client: Client<true>) {
	startedAt = Date.now()
	shuffleOrder()

	if (timer) clearInterval(timer)

	void tick(client)
	timer = setInterval(() => void tick(client), INTERVAL_MS)
}
