import { Client } from 'discord.js'
import { redis } from './redis.js'

export interface CheckResult {
	ok: boolean
	latency: number
}

interface UptimeResponse {
	webhook?: {
		current?: boolean
	}
}

const UPTIME_API_URL = process.env.UPTIME_API_URL ?? 'https://api.voidpresence.com/v1/uptime'

const HEARTBEAT_MAX_AGE_MS = 5 * 60 * 1000

export async function checkWebhook(): Promise<CheckResult> {
	const start = Date.now()
	try {
		const res = await fetch(UPTIME_API_URL, { signal: AbortSignal.timeout(15000) })
		if (!res.ok) return { ok: false, latency: Date.now() - start }

		const data = (await res.json()) as UptimeResponse
		const ok = Boolean(data?.webhook?.current)

		return { ok, latency: Date.now() - start }
	} catch {
		return { ok: false, latency: -1 }
	}
}

export async function checkBot(client: Client): Promise<CheckResult> {
	const start = Date.now()

	let heartbeat: number | null = null
	try {
		heartbeat = await redis.get<number>('bot:heartbeat')
	} catch {
		heartbeat = null
	}

	const latency =
		typeof client.ws.ping === 'number' && client.ws.ping >= 0
			? Math.round(client.ws.ping)
			: Date.now() - start

	if (!heartbeat) return { ok: false, latency }

	return { ok: Date.now() - heartbeat < HEARTBEAT_MAX_AGE_MS, latency }
}

let webhookHealthy = true

export async function refreshWebhookHealth(): Promise<CheckResult> {
	const result = await checkWebhook()
	webhookHealthy = result.ok
	return result
}

export function webhookIsHealthy(): boolean {
	return webhookHealthy
}
