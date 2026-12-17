import { Client, Collection } from 'discord.js'
import fs from 'fs'
import path from 'path'
import { fileURLToPath, pathToFileURL } from 'url'

const commandsPath = path.resolve(fileURLToPath(new URL('../commands', import.meta.url)))

export async function loadCommands(client: Client & { commands: Collection<string, any> }) {
	const files = fs.readdirSync(commandsPath).filter(f => f.endsWith('.ts') || f.endsWith('.js'))

	if (!client.commands) {
		client.commands = new Collection()
	}

	for (const file of files) {
		const command = (await import(pathToFileURL(path.join(commandsPath, file)).href)).default

		if (!command?.data?.name || typeof command.execute !== 'function') {
			console.warn(`[commands] skipping invalid command file: ${file}`)
			continue
		}

		client.commands.set(command.data.name, command)
	}
}
