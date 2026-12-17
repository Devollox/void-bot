import 'dotenv/config'
import { redis } from './redis.js'

export interface GitHubData {
	version: string
	downloads: number
}

interface GitHubAsset {
	name: string
	download_count?: number
}

interface GitHubRelease {
	tag_name: string
	assets?: GitHubAsset[]
}

const REPO = 'Devollox/void-presence'

const DATA_KEY = 'gh:stats:data'
const TS_KEY = 'gh:stats:ts'
const ETAG_KEY = 'gh:stats:etag'

const FRESH_MS = 5 * 60 * 1000
const DATA_TTL = 6 * 60 * 60
const ETAG_TTL = 7 * 24 * 60 * 60

let memory: GitHubData | null = null
let inFlight: Promise<GitHubData> | null = null

async function redisGet<T>(key: string): Promise<T | null> {
	try {
		return await redis.get<T>(key)
	} catch {
		return null
	}
}

async function redisSet(key: string, value: unknown, ex?: number): Promise<void> {
	try {
		await redis.set(key, value, ex ? { ex } : undefined)
	} catch {}
}

interface FetchResult {
	releases: GitHubRelease[]
	notModified: boolean
	etag: string | null
}

async function fetchReleases(etag: string | null): Promise<FetchResult> {
	const releases: GitHubRelease[] = []
	let notModified = false
	let firstEtag: string | null = null

	const token = process.env.GITHUB_TOKEN
	let page = 1

	while (true) {
		const headers: Record<string, string> = {
			'User-Agent': 'void-bot',
			Accept: 'application/vnd.github+json',
			'X-GitHub-Api-Version': '2022-11-28',
		}

		if (token) headers.Authorization = `Bearer ${token}`
		if (page === 1 && etag) headers['If-None-Match'] = etag

		const res = await fetch(
			`https://api.github.com/repos/${REPO}/releases?per_page=100&page=${page}`,
			{
				headers,
				signal: AbortSignal.timeout(10_000),
			}
		)

		if (res.status === 304 && page === 1) {
			notModified = true
			break
		}

		if (!res.ok) throw new Error(`GitHub API responded with ${res.status}`)

		if (page === 1) firstEtag = res.headers.get('etag')

		const data: unknown = await res.json()

		if (!Array.isArray(data) || data.length === 0) break

		releases.push(...(data as GitHubRelease[]))

		if (data.length < 100) break

		page++
	}

	return { releases, notModified, etag: firstEtag }
}

function summarize(releases: GitHubRelease[]): GitHubData {
	if (releases.length === 0) throw new Error('No releases found')

	const version = releases[0].tag_name.replace(/^v/, '')

	const downloads = releases
		.flatMap(release => release.assets ?? [])
		.reduce((sum, asset) => sum + (asset.download_count ?? 0), 0)

	return { version, downloads }
}

async function readCached(): Promise<{ data: GitHubData | null; ts: number }> {
	const [data, ts] = await Promise.all([redisGet<GitHubData>(DATA_KEY), redisGet<number>(TS_KEY)])
	return { data, ts: typeof ts === 'number' ? ts : 0 }
}

async function store(data: GitHubData, etag: string | null): Promise<void> {
	await Promise.all([
		redisSet(DATA_KEY, data, DATA_TTL),
		redisSet(TS_KEY, Date.now(), ETAG_TTL),
		etag ? redisSet(ETAG_KEY, etag, ETAG_TTL) : Promise.resolve(),
	])
}

async function compute(): Promise<GitHubData> {
	const { data: cached, ts } = await readCached()

	if (cached && Date.now() - ts < FRESH_MS) {
		memory = cached
		return cached
	}

	try {
		const etag = await redisGet<string>(ETAG_KEY)
		const { releases, notModified, etag: newEtag } = await fetchReleases(etag)

		if (notModified && cached) {
			await redisSet(TS_KEY, Date.now(), ETAG_TTL)
			memory = cached
			return cached
		}

		const fresh = summarize(releases)
		memory = fresh
		await store(fresh, newEtag)

		return fresh
	} catch (err) {
		console.error('Error fetching GitHub data:', err)

		if (cached) return cached
		if (memory) return memory

		return { version: '0.0.0', downloads: 0 }
	}
}

export async function getGitHubData(): Promise<GitHubData> {
	if (inFlight) return inFlight

	inFlight = compute().finally(() => {
		inFlight = null
	})

	return inFlight
}
