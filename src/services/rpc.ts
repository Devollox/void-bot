import { ActivityType, Client } from 'discord.js'

type Activity = { name: string; type: ActivityType }

const INTERVAL_MS = 30000

let timer: NodeJS.Timeout | null = null
let index = 0

function applyActivity(client: Client<true>) {
	const activities: Activity[] = [
		{ name: 'Looks into the Void', type: ActivityType.Watching },
		{ name: 'The silence between stars', type: ActivityType.Listening },
		{ name: 'Echoes from the Void', type: ActivityType.Listening },
		{ name: 'Shadows drift by', type: ActivityType.Watching },
		{ name: 'In the Void', type: ActivityType.Playing },
		{ name: 'Who stares back', type: ActivityType.Competing },
	]
	const activity = activities[index % activities.length]
	index = (index + 1) % activities.length

	client.user.setPresence({
		activities: [activity],
		status: 'online',
	})
}

export function updateRPC(client: Client<true>) {
	if (timer) clearInterval(timer)

	applyActivity(client)
	timer = setInterval(() => applyActivity(client), INTERVAL_MS)
}
