import { Client } from 'discord.js'
import fs from 'fs'
import path from 'path'
import { fileURLToPath, pathToFileURL } from 'url'

const eventsPath = path.resolve(fileURLToPath(new URL('../events', import.meta.url)))

export async function loadEvents(client: Client) {
	const files = fs.readdirSync(eventsPath).filter(f => f.endsWith('.ts') || f.endsWith('.js'))

	for (const file of files) {
		const event = (await import(pathToFileURL(path.join(eventsPath, file)).href)).default

		if (!event?.name || typeof event.execute !== 'function') {
			console.warn(`[events] skipping invalid event file: ${file}`)
			continue
		}

		client.on(event.name, event.execute)
	}
}
