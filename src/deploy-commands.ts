import 'dotenv/config'
import { REST, Routes } from 'discord.js'
import fs from 'fs'
import path from 'path'
import { fileURLToPath, pathToFileURL } from 'url'

const commandsPath = path.resolve(fileURLToPath(new URL('./commands', import.meta.url)))
const files = fs.readdirSync(commandsPath).filter(f => f.endsWith('.ts') || f.endsWith('.js'))

const commands = []

for (const file of files) {
	const command = (await import(pathToFileURL(path.join(commandsPath, file)).href)).default
	if (command?.data) {
		commands.push(command.data.toJSON())
	}
}

const token = process.env.DISCORD_TOKEN
const botId = process.env.DISCORD_BOT_ID

if (!token || !botId) {
	console.error('[deploy] DISCORD_TOKEN or DISCORD_BOT_ID is not set')
	process.exit(1)
}

const rest = new REST().setToken(token)

console.log(`Registering ${commands.length} commands...`)

await rest.put(Routes.applicationCommands(botId), { body: commands })

console.log('Done!')
