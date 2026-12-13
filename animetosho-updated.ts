/// <reference path="./types/anime-torrent-provider.d.ts" />
/// <reference path="./types/core.d.ts" />

// ---------------------------------------------------------------------------------------------
// Release filters: words typed in the search box that narrow the results.
//   bd / bluray   Blu-ray releases (remuxes included)    remux   remuxes only
//   web           web releases                            dvd     DVD releases
//   dub / dual    English audio (dubbed or dual audio)    german / ger / deutsch   German audio
//   hevc / x265 / av1
//   2160 / 4k / 1080 / 720 / 480
//   cached        only releases TorBox already has (instant)
//   dead          also show torrents without seeders      all     ignore the default words from the settings
// Put "-" in front of a word to exclude it instead ("-web", "-dub", "-cached").
// Other words still refine the title as before.
// ---------------------------------------------------------------------------------------------

type RFSource = "remux" | "bd" | "dvd" | "web" | ""

interface RFInfo {
    source: RFSource
    dual: boolean
    dub: boolean
    ger: boolean
    hevc: boolean
    av1: boolean
    res: number
}

interface RFWant {
    include: string[]
    exclude: string[]
}

interface RFQuery {
    text: string
    want: RFWant
}

const RF_WORDS: { [word: string]: string } = {
    "bd": "bd", "bluray": "bd", "blu-ray": "bd", "bdrip": "bd",
    "remux": "remux",
    "web": "web", "webdl": "web", "web-dl": "web", "webrip": "web",
    "dvd": "dvd",
    "dub": "dub", "dubbed": "dub", "dual": "dub", "dualaudio": "dub", "dual-audio": "dub",
    "german": "ger", "ger": "ger", "deutsch": "ger", "gerdub": "ger",
    "hevc": "hevc", "x265": "hevc", "h265": "hevc", "h.265": "hevc",
    "av1": "av1",
    "cached": "cached", "dead": "dead", "all": "all",
    "2160": "2160", "2160p": "2160", "4k": "2160",
    "1080": "1080", "1080p": "1080",
    "720": "720", "720p": "720",
    "480": "480", "480p": "480",
}

const RF_WEB_GROUPS = /^\[(?:SubsPlease|Erai-raws|HorribleSubs|ToonsHub|Tsundere-Raws|SubsPlus\+|Yameii|VARYG|ASW|DKB)\]/i

// Splits the search box text into filter words and the rest.
function rfParseQuery(query: string): RFQuery {
    const include: string[] = []
    const exclude: string[] = []
    const rest: string[] = []
    for (const raw of (query || "").trim().split(/\s+/)) {
        if (!raw) continue
        const neg = raw.startsWith("-") && raw.length > 1
        const word = (neg ? raw.slice(1) : raw).toLowerCase()
        const key = RF_WORDS[word]
        if (key) {
            (neg ? exclude : include).push(key)
        } else {
            rest.push(raw)
        }
    }
    return { text: rest.join(" "), want: { include: [...new Set(include)], exclude: [...new Set(exclude)] } }
}

function rfInfo(name: string, extra?: { dualAudio?: boolean }): RFInfo {
    const n = name || ""
    let source: RFSource = ""
    if (/\bremux\b|\bBDMV\b/i.test(n)) source = "remux"
    else if (/\b(?:BD(?:Rip)?|BRRip|Blu[\s._-]?Ray|BD\d{3,4}p?|UHD[\s._-]?BD)\b/i.test(n)) source = "bd"
    else if (/\bDVD(?:Rip|5|9)?\b|\bR2J\b/i.test(n)) source = "dvd"
    else if (/\bWEB(?:[\s._-]?(?:DL|Rip))?\b|\bWEB\d{3,4}p?\b/i.test(n) ||
        /\b(?:CR|AMZN|NF|DSNP|HIDIVE|HIDI|ADN|ABEMA|Baha|B-Global|Crunchyroll|Funimation|Netflix)\b/.test(n) ||
        RF_WEB_GROUPS.test(n) || /\(Weekly\)|\[Weekly\]/i.test(n)) source = "web"

    const dualMark = !!extra?.dualAudio ||
        /\bdual[\s._-]?audio\b|\bmulti[\s._-]?audios?\b/i.test(n) ||
        /\bDUAL\b/.test(n) ||
        /\b(?:JA|JP|JPN|JAP|Japanese)\s*[+&\/]\s*(?:EN|ENG|English)\b/i.test(n) ||
        /\b(?:EN|ENG|English)\s*[+&\/]\s*(?:JA|JP|JPN|JAP|Japanese)\b/i.test(n)
    // A dub in another language (Mandarin, Spanish, French...) is not an English dub
    const otherDub = /\b(?:Mandarin|Chinese|Cantonese|Spanish|Latino|Castilian|Portuguese|Brazilian|French|German|Deutsch|Italian|Hindi|Tamil|Telugu|Russian|Arabic|Korean|Thai|Indonesian|Vietnamese|Polish|Turkish)[\s._-]*Dub/i.test(n)
    const french = /\b(?:VF|VFF|VFQ|VOSTFR|TRUEFRENCH)\b/.test(n) && !/\b(?:EN|ENG|English)\b/i.test(n)
    // German audio: "German Dub DL", "GerDub", "(German/Deutsch, Japanese Dubs)", "[DF]", "GER BD Remux", "German ver"
    const ger = /\bGer(?:man)?[\s._-]*(?:Dub(?:bed)?|DL)\b|\bGerDub\b|\bDeutsch\b|\[DF\]|\bGER[\s._-]*(?:BD|DL|Dub|Remux|[+&\/])|\b(?:JAP|JPN|JA)[\s._-]*[+&\/][\s._-]*GER\b|\bGerman[\s._-]*(?:Jap(?:anese)?|ver)\b/.test(n) ||
        /\bgerman[\s._-]*dub|\bdeutsch\b|\bgerdub\b/i.test(n) ||
        /\bAudio\b[^\]\)]*\bGER\b/i.test(n) ||
        (/\bGerman\b/i.test(n) && !/\bGerman[\s._-]*Sub/i.test(n))
    // Multi-audio releases that list other languages but not English don't have English audio
    const english = /\b(?:English|ENG|EN)\b/i.test(n)
    const dual = dualMark && !french && !(ger && !english)
    const dub = !otherDub && /\b(?:english[\s._-]*|en[\s._-]*)?dub(?:bed)?\b/i.test(n) && !(ger && !english)

    const hevc = /\b(?:HEVC|[xh][\s.]?265)\b/i.test(n)
    const av1 = /\bAV1\b/i.test(n)

    let res = 0
    const m = n.match(/\b(2160|1440|1080|720|576|540|480|360)[pi]\b/i) || n.match(/\b\d{3,4}x(2160|1440|1080|720|576|540|480|360)p?\b/i)
    if (m) res = parseInt(m[1])
    else if (/\b4K\b|\bUHD\b/i.test(n)) res = 2160

    return { source, dual, dub, ger, hevc, av1, res }
}

function rfHas(info: RFInfo, key: string): boolean {
    switch (key) {
        case "bd": return info.source === "bd" || info.source === "remux"
        case "remux": return info.source === "remux"
        case "web": return info.source === "web"
        case "dvd": return info.source === "dvd"
        case "dub": return info.dual || info.dub
        case "ger": return info.ger
        case "hevc": return info.hevc
        case "av1": return info.av1
        case "2160": case "1080": case "720": case "480": return info.res === parseInt(key)
    }
    return true
}

function rfActive(want: RFWant): boolean {
    return want.include.length > 0 || want.exclude.length > 0
}

// Words that aren't about the release name; handled by rfFinish
const RF_SPECIAL = ["cached", "dead", "all"]

function rfMatches(info: RFInfo, want: RFWant): boolean {
    // Words of the same kind are alternatives ("bd web" = either), different kinds must all match.
    const groups: { [g: string]: string[] } = {}
    for (const k of want.include) {
        if (RF_SPECIAL.includes(k)) continue
        const g = /^\d+$/.test(k) ? "res" : (k === "bd" || k === "remux" || k === "web" || k === "dvd") ? "src" : k
        ;(groups[g] = groups[g] || []).push(k)
    }
    for (const g in groups) {
        if (!groups[g].some(k => rfHas(info, k))) return false
    }
    for (const k of want.exclude) {
        if (RF_SPECIAL.includes(k)) continue
        if (rfHas(info, k)) return false
    }
    return true
}

// Adds standard tags Seanime's own filters can read ("Dubbed" filter, "Original + Dub" badge).
function rfTagName(name: string, info: RFInfo): string {
    let out = name
    if (info.dual && !/\bdual[\s._-]?audio\b|\bmulti[\s._-]?audios?\b/i.test(out)) out += " [Dual Audio]"
    else if (!info.dual && info.dub && !/\bdub(?:bed)?\b/i.test(out)) out += " [Dub]"
    return out
}

// Search terms that make the site return more of the wanted releases (OR-group syntax).
function rfSearchTerms(want: RFWant): string {
    const terms: string[] = []
    const src = want.include.filter(k => k === "bd" || k === "remux" || k === "web" || k === "dvd")
    if (src.length === 1) {
        if (src[0] === "bd") terms.push("(BD|Blu-ray|BluRay|BDRip|Remux)")
        if (src[0] === "remux") terms.push("Remux")
        if (src[0] === "web") terms.push("(WEB|WEB-DL|WEBRip|CR|AMZN|NF|SubsPlease|Erai-raws)")
        if (src[0] === "dvd") terms.push("(DVD|DVDRip)")
    }
    if (want.include.includes("dub")) terms.push("(Dual|Dub|Dubbed|Multi-Audio)")
    if (want.include.includes("ger")) terms.push("(German|Deutsch|GerDub|GER)")
    return terms.join(" ")
}
// ---------------------------------------------------------------------------------------------

// ---------------------------------------------------------------------------------------------
// SeaDex lookup: which Nyaa releases SeaDex lists for an AniList entry (best and alternatives).
// ---------------------------------------------------------------------------------------------

interface SDRelease {
    infoHash: string
    isBest: boolean
    dualAudio: boolean
    url: string
    releaseGroup: string
    created: string
    size: number
    fileNames: string[]
    tags: string[]
}

interface SDEntry {
    incomplete: boolean
    notes: string
    releases: SDRelease[]
}

const SD_DEFAULT_URL = "https://seadex.moe/api/collections/entries/records"
const SD_CACHE: { [id: number]: { at: number, entry: SDEntry | null } } = {}

async function sdFetchEntry(mediaId: number, baseUrl: string = SD_DEFAULT_URL): Promise<SDEntry | null> {
    if (!mediaId) return null
    const cached = SD_CACHE[mediaId]
    if (cached && Date.now() - cached.at < 30 * 60 * 1000) return cached.entry

    const filter = encodeURIComponent(`alID="${mediaId}"`)
    const res = await fetch(`${baseUrl}?page=1&perPage=1&filter=${filter}&skipTotal=1&expand=trs`, { timeout: 10 })
    if (!res.ok) throw new Error(`SeaDex request failed with status ${res.status}`)
    const data = res.json() as any
    const item = data && data.items && data.items[0]
    let entry: SDEntry | null = null
    if (item) {
        const trs: any[] = (item.expand && item.expand.trs) || []
        entry = {
            incomplete: !!item.incomplete,
            notes: item.notes || "",
            releases: trs
                .filter(tr => tr.tracker === "Nyaa" && tr.url && tr.url.includes("nyaa.si") && tr.infoHash && tr.infoHash !== "<redacted>")
                .map(tr => ({
                    infoHash: String(tr.infoHash).toLowerCase(),
                    isBest: !!tr.isBest,
                    dualAudio: !!tr.dualAudio,
                    url: tr.url,
                    releaseGroup: tr.releaseGroup || "",
                    created: tr.created || "",
                    size: (tr.files || []).reduce((sum: number, f: any) => sum + (f.length || 0), 0),
                    fileNames: (tr.files || []).map((f: any) => f.name || f.path || ""),
                    tags: tr.tags || [],
                })),
        }
    }
    SD_CACHE[mediaId] = { at: Date.now(), entry }
    return entry
}

// Marks results that SeaDex lists as the best release (shows Seanime's "Highest quality" badge).
async function sdMarkBest(torrents: AnimeTorrent[], mediaId: number): Promise<void> {
    if (!torrents.length || !mediaId) return
    try {
        const entry = await sdFetchEntry(mediaId)
        if (!entry) return
        const best = new Set(entry.releases.filter(r => r.isBest).map(r => r.infoHash))
        for (const t of torrents) {
            if (t.infoHash && best.has(t.infoHash.toLowerCase())) t.isBestRelease = true
        }
    } catch (e) {
        console.warn("SeaDex lookup failed: " + (e as Error).message)
    }
}

function sdMagnet(infoHash: string, name: string): string {
    const trackers = [
        "http://nyaa.tracker.wf:7777/announce",
        "udp://open.stealth.si:80/announce",
        "udp://tracker.opentrackr.org:1337/announce",
        "udp://exodus.desync.com:6969/announce",
        "udp://tracker.torrent.eu.org:451/announce",
    ]
    return `magnet:?xt=urn:btih:${infoHash}&dn=${encodeURIComponent(name)}` + trackers.map(t => "&tr=" + encodeURIComponent(t)).join("")
}
// ---------------------------------------------------------------------------------------------

// Builds a result for a SeaDex release, reading the name, seeders and size from its Nyaa page.
async function sdBuildTorrent(r: SDRelease, fallbackTitle: string): Promise<AnimeTorrent> {
    let date = ""
    try {
        const d = new Date(r.created.replace(" ", "T"))
        if (!isNaN(d.getTime())) date = d.toISOString()
    } catch (e) { }
    const t: AnimeTorrent = {
        name: `[${r.releaseGroup}] ${fallbackTitle}`,
        date: date,
        size: r.size,
        formattedSize: "",
        seeders: -1,
        leechers: 0,
        downloadCount: 0,
        link: r.url,
        downloadUrl: r.url.replace("/view/", "/download/") + ".torrent",
        infoHash: r.infoHash,
        magnetLink: "",
        resolution: "",
        isBatch: true,
        episodeNumber: -1,
        releaseGroup: r.releaseGroup,
        isBestRelease: r.isBest,
        confirmed: true,
    }
    try {
        const res = await fetch(r.url, { timeout: 10 })
        if (res.ok) {
            const $ = LoadDoc(res.text())
            const pageTitle = $("h3.panel-title").first().text().trim()
            if (pageTitle) t.name = pageTitle
            $(".panel-body .row div.col-md-1").each((i, el) => {
                const label = el.text().trim()
                const value = el.next().text().trim()
                if (label === "Seeders:") t.seeders = parseInt(value) || 0
                else if (label === "Leechers:") t.leechers = parseInt(value) || 0
                else if (label === "Completed:" || label === "Downloads:") t.downloadCount = parseInt(value) || 0
                else if (label === "File size:") t.formattedSize = value
            })
        }
    } catch (e) {
        console.warn("SeaDex: Could not load " + r.url + ": " + (e as Error).message)
    }
    try {
        const metadata = $habari.parse(t.name)
        t.resolution = metadata.video_resolution || ""
    } catch (e) { }
    return t
}

// ---------------------------------------------------------------------------------------------
// Settings-based extras: default filter words, hiding dead torrents, TorBox cached marks.
//
// TorBox: the API key is NOT stored in this extension. It is read at search time from Seanime's
// own Debrid settings (the local Seanime server), kept in memory only, and sent only to TorBox.
// ---------------------------------------------------------------------------------------------

const QOL_TB_API = "https://api.torbox.app/v1/api"
const QOL_CACHE: { key?: { at: number, value: string }, hashes: { [h: string]: { at: number, cached: boolean } } } = { hashes: {} }

function qolPref(name: string, fallback: string): string {
    try {
        const v = $getUserPreference(name)
        if (v !== undefined && v !== null && String(v).trim() !== "") return String(v).trim()
    } catch (e) { }
    return fallback
}

// Typed filter words replace the default words from the settings; "all" turns the defaults off.
function qolParseQuery(query: string): RFQuery {
    const typed = rfParseQuery(query)
    if (typed.want.include.includes("all")) return typed
    if (typed.want.include.length || typed.want.exclude.length) return typed
    const defaults = rfParseQuery(qolPref("defaultWords", ""))
    return { text: typed.text, want: defaults.want }
}

async function qolTorBoxKey(): Promise<string> {
    const k = QOL_CACHE.key
    if (k && Date.now() - k.at < 5 * 60 * 1000) return k.value
    let value = ""
    try {
        const base = qolPref("seanimeUrl", "http://127.0.0.1:43211").replace(/\/+$/, "")
        const res = await fetch(base + "/api/v1/debrid/settings", { timeout: 5 })
        if (res.ok) {
            const body = res.json() as any
            const d = body && body.data
            if (d && d.enabled && String(d.provider).toLowerCase() === "torbox" && d.apiKey) value = String(d.apiKey)
        }
    } catch (e) { }
    QOL_CACHE.key = { at: Date.now(), value }
    return value
}

// Returns the set of info hashes TorBox has cached (empty if TorBox isn't set up in Seanime).
async function qolTorBoxCached(hashes: string[]): Promise<Set<string> | null> {
    const wanted = [...new Set(hashes.map(h => (h || "").toLowerCase()).filter(h => /^[a-f0-9]{40}$/.test(h)))]
    if (!wanted.length) return new Set()
    const key = await qolTorBoxKey()
    if (!key) return null
    const now = Date.now()
    const todo = wanted.filter(h => !(QOL_CACHE.hashes[h] && now - QOL_CACHE.hashes[h].at < 10 * 60 * 1000))
    for (let i = 0; i < todo.length; i += 100) {
        const batch = todo.slice(i, i + 100)
        try {
            const res = await fetch(`${QOL_TB_API}/torrents/checkcached?hash=${batch.join(",")}&format=list`, {
                headers: { "Authorization": "Bearer " + key },
                timeout: 10,
            })
            if (!res.ok) continue
            const body = res.json() as any
            const found = new Set<string>(((body && body.data) || []).map((it: any) => String(it.hash || "").toLowerCase()))
            for (const h of batch) QOL_CACHE.hashes[h] = { at: now, cached: found.has(h) }
        } catch (e) {
            console.warn("TorBox cache check failed: " + (e as Error).message)
        }
    }
    return new Set(wanted.filter(h => QOL_CACHE.hashes[h] && QOL_CACHE.hashes[h].cached))
}

// Applies "cached"/"-cached", and hides dead torrents
// (fewer seeders than the setting), unless TorBox has them cached or "dead" was typed.
async function qolFinish(torrents: AnimeTorrent[], want: RFWant): Promise<AnimeTorrent[]> {
    const onlyCached = want.include.includes("cached") || qolPref("onlyCached", "false") === "true"
    const noCached = want.exclude.includes("cached")
    const showDead = want.include.includes("dead")
    const minSeeders = parseInt(qolPref("minSeeders", "1")) || 0
    const isDead = (t: AnimeTorrent) => !showDead && t.seeders >= 0 && t.seeders < minSeeders

    // Ask TorBox as little as possible (Seanime checks the list itself after every search):
    // everything only for "cached"/"-cached", otherwise just the dead torrents that would be hidden
    const toCheck = (onlyCached || noCached) ? torrents : torrents.filter(isDead)
    const cached = toCheck.length ? await qolTorBoxCached(toCheck.map(t => t.infoHash || "")) : new Set<string>()

    const out: AnimeTorrent[] = []
    for (const t of torrents) {
        const isCached = !!cached && !!t.infoHash && cached.has(t.infoHash.toLowerCase())
        if (cached && onlyCached && !isCached) continue
        if (noCached && isCached) continue
        // seeders -1 means unknown (not scraped), keep those; cached ones play anyway
        if (isDead(t) && !isCached) continue
        out.push(t)
    }
    return out
}

// Puts SeaDex's best release(s) for this anime at the top of every search ("Highest quality"),
// even when it's a season pack and batches are off. When TorBox is set up in Seanime, only
// releases TorBox has cached are added; without TorBox they're added as long as someone seeds them.
async function qolPinBest(results: AnimeTorrent[], media: AnimeSmartSearchOptions["media"], want: RFWant): Promise<AnimeTorrent[]> {
    if (!media || !media.id || qolPref("pinBest", "true") !== "true") return results
    let entry: SDEntry | null = null
    try {
        entry = await sdFetchEntry(media.id)
    } catch (e) {
        return results
    }
    if (!entry) return results
    // SeaDex's best Nyaa release; when the best one is on a private tracker, its listed alternatives
    // (the same ones the "Best releases" toggle and the "Highest quality" badge show)
    const best = entry.releases.filter(r => r.isBest).length ? entry.releases.filter(r => r.isBest) : entry.releases
    if (!best.length) return results

    const cached = await qolTorBoxCached(best.map(r => r.infoHash))
    const title = media.romajiTitle || media.englishTitle || ""
    const pinned: AnimeTorrent[] = []
    let rest = results
    for (const r of best) {
        if (cached && !cached.has(r.infoHash)) continue
        const already = rest.find(t => (t.infoHash || "").toLowerCase() === r.infoHash)
        let t: AnimeTorrent
        if (already) {
            rest = rest.filter(x => x !== already)
            t = already
        } else {
            t = await sdBuildTorrent(r, title)
            if (rfActive(want) && !rfMatches(rfInfo(t.name, { dualAudio: r.dualAudio }), want)) continue
            if (!cached && t.seeders === 0) continue
            t.name = rfTagName(t.name, rfInfo(t.name, { dualAudio: r.dualAudio }))
        }
        t.isBestRelease = true
        pinned.push(t)
    }
    return pinned.concat(rest)
}


interface AnimeToshoTorrent {
    anidb_aid: number;
    anidb_eid: number;
    anidb_fid: number | null;
    anidex_id: number | null;
    article_title: string;
    article_url: string;
    is_seadex?: boolean;
    id: number;
    info_hash: string;
    info_hash_v2: string | null;
    leechers: number;
    link: string;
    magnet_uri: string;
    nekobt_id: number | null;
    num_files: number;
    nyaa_id: number;
    nyaa_subdom: string | null;
    nzb_url: string | null;
    seeders: number;
    status: string;
    timestamp: number;
    title: string;
    torrent_downloaded_count: number;
    torrent_name: string;
    torrent_url: string;
    tosho_id: number | null;
    total_size: number;
    tracker_updated: number;
    website_url: string | null;
}

class Provider {
    private jsonFeedUrl = "https://feed.animetosho.net/feed/json"

    public getSettings(): AnimeProviderSettings {
        return {
            type: "main",
            canSmartSearch: true,
            smartSearchFilters: ["batch", "episodeNumber", "resolution", "query", "bestReleases"],
            supportsAdult: false,
        }
    }

    private getUserOrderPreference(preferenceName: string, fallback: string): string {
        const value = $getUserPreference(preferenceName)
        if (value && value.trim()) return value.trim()
        return fallback
    }

    private getSearchOrder(): string {
        return this.getUserOrderPreference("searchOrder", "size-d")
    }

    private getBatchSearchOrder(): string {
        return this.getUserOrderPreference("batchSearchOrder", "size-d")
    }

    private getSingleEpisodeSearchOrder(): string {
        return this.getUserOrderPreference("singleEpisodeSearchOrder", "size-d")
    }

    private getLatestTorrentsOrder(): string {
        return this.getUserOrderPreference("latestTorrentsOrder", "date-d")
    }

    private normalizeFeedUrl(value: string): string {
        let url = value.trim().split("#")[0].replace(/\/+$/, "")
        if (url && !/^https?:\/\//i.test(url)) url = "https://" + url
        return url
    }

    private getJsonFeedUrl(): string {
        return this.normalizeFeedUrl($getUserPreference("jsonURL") || "") || this.jsonFeedUrl
    }

    private getFallbackJsonFeedUrl(): string {
        return this.normalizeFeedUrl($getUserPreference("fallbackJsonURL") || "")
    }

    private buildApiUrl(
        params: Record<string, string | number | boolean | undefined>,
        base: string = this.getJsonFeedUrl(),
    ): string {
        const query = Object.entries(params)
            .filter(([, value]) => value !== undefined && value !== null && value !== "")
            .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
            .join("&")

        const separator = base.includes("?") ? (/[?&]$/.test(base) ? "" : "&") : "?"
        return `${base}${query ? separator + query : ""}`
    }

    private getMaxPages(): number {
        const value = parseInt(String($getUserPreference("maxPages") ?? ""), 10)
        if (!Number.isNaN(value)) {
            return Math.max(1, Math.min(10, value))
        }
        return 3
    }

    public async getLatest(): Promise<AnimeTorrent[]> {
        try {
            console.log("AnimeTosho (NEW): Fetching latest torrents")
            const torrents = await this.fetchTorrentsPaginated({ cat: "2020", limit: 100, order: this.getLatestTorrentsOrder() }, this.getMaxPages())
            return this.torrentSliceToAnimeTorrentSlice(torrents, false, null)
        }
        catch (error) {
            const e = error as Error
            console.error("AnimeTosho (NEW): Error fetching latest: " + e.message)
            throw e
        }
    }

    public async search(options: AnimeSearchOptions): Promise<AnimeTorrent[]> {
        try {
            const parsed = qolParseQuery(options.query)
            const q = this.sanitizeTitle(parsed.text || (options.media ? (options.media.romajiTitle || options.media.englishTitle || "") : ""))
            console.log(`AnimeTosho (NEW): Searching for "${q}"`)
            const torrents = await this.fetchTorrentsPaginated({ cat: "2020", q, limit: 100, order: this.getSearchOrder() }, this.getMaxPages())
            return await qolFinish(this.applyFilterWords(this.torrentSliceToAnimeTorrentSlice(torrents, false, options.media), parsed.want), parsed.want)
        }
        catch (error) {
            const e = error as Error
            console.error("AnimeTosho (NEW): Error searching: " + e.message)
            throw e
        }
    }

    public async smartSearch(options: AnimeSmartSearchOptions): Promise<AnimeTorrent[]> {
        const results = await this.smartSearchInner(options)
        if (options.bestReleases) return results
        return qolPinBest(results, options.media, qolParseQuery(options.query).want)
    }

    private async smartSearchInner(options: AnimeSmartSearchOptions): Promise<AnimeTorrent[]> {
        try {
            // Filter words ("bd", "dub", "-web"...) narrow the results, the rest refines the title
            const parsed = qolParseQuery(options.query)
            options = { ...options, query: parsed.text }
            if (options.bestReleases || options.batch) {
                console.log("AnimeTosho (NEW): Smart searching for batches...")
                return await qolFinish(this.applyFilterWords(await this.smartSearchBatch(options), parsed.want), parsed.want)
            }
            console.log(`AnimeTosho (NEW): Smart searching for episode ${options.episodeNumber}...`)
            // Blu-ray releases mostly come as batches; Seanime can stream one episode out of a batch
            const wantsDisc = parsed.want.include.includes("bd") || parsed.want.include.includes("remux")
            const single = options.media.format === "MOVIE" || options.media.episodeCount === 1
            if (wantsDisc && !single) {
                const [episodes, batches] = await Promise.all([
                    this.smartSearchSingleEpisode(options),
                    this.smartSearchBatch({ ...options, batch: true, bestReleases: false }),
                ])
                const merged = [...episodes, ...batches.filter(b => !episodes.some(e => e.link === b.link))]
                return await qolFinish(this.applyFilterWords(merged, parsed.want), parsed.want)
            }
            let final = await qolFinish(this.applyFilterWords(await this.smartSearchSingleEpisode(options), parsed.want), parsed.want)
            // No single-episode release (common for older shows): show the season packs instead
            if (final.length === 0 && !single) {
                console.log("AnimeTosho (NEW): No episode releases, falling back to batches")
                final = await qolFinish(this.applyFilterWords(await this.smartSearchBatch({ ...options, batch: true, bestReleases: false }), parsed.want), parsed.want)
            }
            return final
        }
        catch (error) {
            const e = error as Error
            console.error("AnimeTosho (NEW): Error in smart search: " + e.message)
            throw e
        }
    }

    private async smartSearchBatch(options: AnimeSmartSearchOptions): Promise<AnimeTorrent[]> {
        let atTorrents: AnimeToshoTorrent[] = []
        let foundByID = false
        const media = options.media

        if (options.anidbAID && options.anidbAID > 0) {
            console.log(`AnimeTosho (NEW): Searching batches by AID ${options.anidbAID}`)
            try {
                const torrents = await this.searchByAID(
                    options.anidbAID,
                    options.query,
                    options.resolution || "",
                    this.getBatchSearchOrder(),
                    options.bestReleases,
                )

                atTorrents = torrents
                    .filter(t => !options.bestReleases || t.is_seadex === true)
                    .filter(t => this.isBatchCandidate(t, media))

                if (atTorrents.length > 0) {
                    foundByID = true
                }
            }
            catch (e) {
                if ((e as any)?.code === "feed_unavailable") throw e
                console.warn("AnimeTosho (NEW): searchByAID failed: " + (e as Error).message)
            }
        }

        if (foundByID) {
            console.log(`AnimeTosho (NEW): Found ${atTorrents.length} batches by AID`)
            return this.torrentSliceToAnimeTorrentSlice(atTorrents, true, media)
        }

        // Fallback: Search by query
        console.log("AnimeTosho (NEW): Fallback: Searching batches by query")
        const queries = this.buildSmartSearchQueries(options)
        let allTorrents: AnimeToshoTorrent[] = []

        const searchPromises = queries.map(query => {
            return this.fetchSmartSearchQuery({
                cat: "2020",
                limit: 100,
                order: this.getBatchSearchOrder(),
                hq: options.bestReleases ? 1 : undefined,
            }, options, query)
        })

        try {
            const results = await Promise.all(searchPromises)
            allTorrents = results.flat()
        }
        catch (error) {
            const e = error as Error
            console.error("AnimeTosho (NEW): Batch query search failed: " + e.message)
            throw e
        }

        // Keep confirmed batches and plausible unlabeled packs
        allTorrents = allTorrents
            .filter(t => !options.bestReleases || t.is_seadex === true)
            .filter(t => this.isBatchCandidate(t, media))

        // Convert and remove duplicates
        const animeTorrents = this.torrentSliceToAnimeTorrentSlice(allTorrents, false, media)
        const uniqueTorrents = [...new Map(animeTorrents.map(t => [t.link, t])).values()]

        console.log(`AnimeTosho (NEW): Found ${uniqueTorrents.length} batches by query`)
        return uniqueTorrents
    }

    private async smartSearchSingleEpisode(options: AnimeSmartSearchOptions): Promise<AnimeTorrent[]> {
        let atTorrents: AnimeToshoTorrent[] = []
        let foundByID = false
        const media = options.media

        if (options.anidbEID && options.anidbEID > 0) {
            console.log(`AnimeTosho (NEW): Searching episode by EID ${options.anidbEID}`)
            try {
                const torrents = await this.searchByEID(options.anidbEID, options.query, options.resolution || "", this.getSingleEpisodeSearchOrder())
                // Keep single episodes even when subtitles or other sidecar files are included
                atTorrents = torrents.filter(t => !this.isBatchTorrent(t, media))

                if (atTorrents.length > 0) {
                    foundByID = true
                }
            }
            catch (e) {
                if ((e as any)?.code === "feed_unavailable") throw e
                console.warn("AnimeTosho (NEW): searchByEID failed: " + (e as Error).message)
            }
        }

        if (foundByID) {
            console.log(`AnimeTosho (NEW): Found ${atTorrents.length} episodes by EID`)
            const episodeNumber = media.format === "MOVIE" || media.episodeCount === 1 ? 1 : options.episodeNumber
            return this.torrentSliceToAnimeTorrentSlice(atTorrents, true, media, episodeNumber)
        }

        if (options.anidbAID && options.anidbAID > 0) {
            console.log(`AnimeTosho (NEW): Fallback: Searching episode by AID ${options.anidbAID}`)
            try {
                const torrents = await this.searchByAID(options.anidbAID, options.query, options.resolution || "", this.getSingleEpisodeSearchOrder())
                // Habari lists both range endpoints and discrete episodes
                // Only title ranges justify including intervening episodes
                // Also accept absolute season numbering
                const wanted = [options.episodeNumber]
                if (media.absoluteSeasonOffset && media.absoluteSeasonOffset > 0) {
                    wanted.push(options.episodeNumber + media.absoluteSeasonOffset)
                }
                const filteredTorrents = torrents.filter(t => {
                    const metadata = $habari.parse(t.title)
                    const episodes = (metadata.episode_number || []).filter(n => n.trim() !== "").map(Number).filter(Number.isFinite)
                    const ranges = this.getEpisodeRanges(t.title)
                    return wanted.some(ep => ep > 0 && (episodes.includes(ep) || ranges.some(([from, to]) => ep >= from && ep <= to)))
                })
                if (filteredTorrents.length > 0) {
                    console.log(`AnimeTosho (NEW): Found ${filteredTorrents.length} episodes by AID`)
                    return this.torrentSliceToAnimeTorrentSlice(filteredTorrents, false, media)
                }
            }
            catch (e) {
                if ((e as any)?.code === "feed_unavailable") throw e
                console.warn("AnimeTosho (NEW): searchByAID failed: " + (e as Error).message)
            }
        }

        // Fallback: Search by query
        console.log("AnimeTosho (NEW): Fallback: Searching episode by query")
        const queries = this.buildSmartSearchQueries(options)
        let allTorrents: AnimeToshoTorrent[] = []

        const searchPromises = queries.map(query => {
            return this.fetchSmartSearchQuery({
                cat: "2020",
                limit: 100,
                order: this.getSingleEpisodeSearchOrder(),
            }, options, query)
        })

        try {
            const results = await Promise.all(searchPromises)
            allTorrents = results.flat()
        }
        catch (error) {
            const e = error as Error
            console.error("AnimeTosho (NEW): Episode query search failed: " + e.message)
            throw e
        }

        // Use the same classification for EID, query and displayed results
        allTorrents = allTorrents.filter(t => !this.isBatchTorrent(t, media))

        // Convert and remove duplicates
        const animeTorrents = this.torrentSliceToAnimeTorrentSlice(allTorrents, false, media)
        const uniqueTorrents = [...new Map(animeTorrents.map(t => [t.link, t])).values()]

        console.log(`AnimeTosho (NEW): Found ${uniqueTorrents.length} episodes by query`)
        return uniqueTorrents
    }
    public async getTorrentInfoHash(torrent: AnimeTorrent): Promise<string> {
        // InfoHash is provided directly by the API
        return torrent.infoHash ? torrent.infoHash.toLowerCase() : ""
    }

    public async getTorrentMagnetLink(torrent: AnimeTorrent): Promise<string> {
        // MagnetLink is provided directly by the API
        return torrent.magnetLink || ""
    }

    //+ --------------------------------------------------------------------------------------------------
    // Helpers
    //+ --------------------------------------------------------------------------------------------------

    // Applies the filter words and adds the standard name tags Seanime's filters read.
    private applyFilterWords(torrents: AnimeTorrent[], want: RFWant): AnimeTorrent[] {
        const out: AnimeTorrent[] = []
        for (const t of torrents) {
            const info = rfInfo(t.name)
            if (rfActive(want) && !rfMatches(info, want)) continue
            t.name = rfTagName(t.name, info)
            out.push(t)
        }
        return out
    }

    private async fetchTorrents(url: string): Promise<AnimeToshoTorrent[]> {
        console.log(`AnimeTosho (NEW): Fetching from ${url}`)

        // Fetch timeout is in seconds; bound the wait before failover
        const res = await fetch(url, { timeout: 20 })
        if (!res.ok) {
            // If the response is not OK, try to parse the error message from the response body
            const errorResponseText = res.text()
            const requestErrorMessage = `Failed to fetch torrents: ${res.status} ${res.statusText}${errorResponseText ? `: ${errorResponseText.slice(0, 500)}` : ""}`
            let apiErrorCode: unknown
            try {
                const parsedErrorResponse: unknown = JSON.parse(errorResponseText)
                // Check if the parsed response has the expected structure for an error response
                if (typeof parsedErrorResponse === "object" && parsedErrorResponse !== null &&
                    "ok" in parsedErrorResponse && parsedErrorResponse.ok === false &&
                    "error" in parsedErrorResponse && typeof parsedErrorResponse.error === "object" &&
                    parsedErrorResponse.error !== null && "code" in parsedErrorResponse.error) {
                    apiErrorCode = parsedErrorResponse.error.code
                }
            }
            catch (parseError) {
                if (!(parseError instanceof SyntaxError)) throw parseError
            }
            // Every failed response throws an error with code (the API's own code, such as query_too_long) and status (the HTTP status)
            // Paging uses status, and the long-query fallback uses code
            throw Object.assign(new Error(requestErrorMessage), { code: apiErrorCode, status: res.status })
        }

        const response = res.json() as any
        if (!Array.isArray(response)) {
            throw new Error("Invalid feed response: expected an array of torrents")
        }
        // Skip malformed entries instead of rejecting the whole page
        const torrents: AnimeToshoTorrent[] = response.filter(t => t && typeof t.title === "string" && t.title.trim() && Number.isFinite(t.timestamp))

        // Clean up impossibly high seeder/leecher counts
        return torrents.map(t => {
            if (t.seeders > 100000) t.seeders = 0
            if (t.leechers > 100000) t.leechers = 0
            return t
        })
    }

    private async fetchTorrentsPaginated(
        params: Record<string, string | number | boolean | undefined>,
        maxPages: number = 10,
    ): Promise<AnimeToshoTorrent[]> {
        const pageSize = 100
        const results: AnimeToshoTorrent[] = []
        const seen = new Set<string>()
        const feedUrls = [...new Set([this.getJsonFeedUrl(), this.getFallbackJsonFeedUrl()].filter(Boolean))]
        const failures: string[] = []
        let feedIndex = 0

        for (let page = 1; page <= maxPages; page++) {
            console.log(`AnimeTosho (NEW): Fetching page ${page} of ${maxPages}`)
            let pageTorrents: AnimeToshoTorrent[]
            while (true) {
                try {
                    const url = this.buildApiUrl({ ...params, page, limit: pageSize }, feedUrls[feedIndex])
                    pageTorrents = await this.fetchTorrents(url)
                    break
                }
                catch (error) {
                    // Request errors (400, 422, query_too_long) fail the same way on every feed, so throw them immediately
                    if ([400, 422].includes((error as any)?.status)) throw error

                    const reason = error instanceof Error ? error.message : String(error)
                    failures.push(`${feedIndex === 0 ? "Primary" : "Fallback"} feed: ${reason}`)
                    feedIndex++
                    if (feedIndex >= feedUrls.length) {
                        if (results.length) return results
                        throw Object.assign(new Error(failures.join("; ")), { code: "feed_unavailable" })
                    }
                    console.warn(`AnimeTosho (NEW): Primary feed failed; retrying page ${page} with the fallback feed`)
                }
            }

            if (pageTorrents.length === 0) break

            console.log(`AnimeTosho (NEW): Found ${pageTorrents.length} torrents on page ${page}`)

            for (const torrent of pageTorrents) {
                const key = torrent.id ? String(torrent.id) : torrent.info_hash || torrent.torrent_url
                if (!key || seen.has(key)) continue
                seen.add(key)
                results.push(torrent)
            }

            if (pageTorrents.length < pageSize) break
        }

        return results
    }

    private isQueryTooLongError(error: unknown): error is { code: "query_too_long" } {
        return typeof error === "object" && error !== null && "code" in error && error.code === "query_too_long"
    }

    private async fetchSmartSearchQuery(
        params: Record<string, string | number | boolean | undefined>,
        options: AnimeSmartSearchOptions,
        query: string,
    ): Promise<AnimeToshoTorrent[]> {
        try {
            // The API rejects queries over 200 characters, so skip the request
            if ([...query].length > 200) throw Object.assign(new Error("Search query is too long"), { code: "query_too_long" })
            return await this.fetchTorrentsPaginated({ ...params, q: query }, this.getMaxPages())
        }
        catch (error) {
            // If the error is not a query-too-long error, rethrow it.
            if (!this.isQueryTooLongError(error)) throw error

            const fallbackQueries = this.buildSmartSearchFallbackQueries(options).filter(q => q !== query)
            if (fallbackQueries.length === 0) throw error

            console.warn("AnimeTosho (NEW): Search query too long; fall back to shorter queries")

            /*
            fallbackQueries.map((q, index) => {
                // The usual settings (cat, limit, order...) plus this query's search text
                const requestParams = { ...params }
                requestParams.q = q

                // The first query gets the full page budget; the others get one page
                let pagesToFetch
                if (index === 0) {
                    pagesToFetch = this.getMaxPages()
                } else {
                    pagesToFetch = 1
                }
                return this.fetchTorrentsPaginated(requestParams, pagesToFetch)
            })
            */
            // Only the first query fetches every page (index ? 1 : this.getMaxPages()); a query the server still rejects is skipped
            let rejected = 0
            const results = await Promise.all(fallbackQueries.map((q, index) =>
                this.fetchTorrentsPaginated({ ...params, q }, index ? 1 : this.getMaxPages()).catch(e => {
                    if (!this.isQueryTooLongError(e)) throw e
                    rejected++
                    return []
                }),
            ))
            if (rejected === fallbackQueries.length) throw error
            return results.flat()
        }
    }

    private searchByAID(aid: number, query: string, quality: string, order: string, bestReleases: boolean = false): Promise<AnimeToshoTorrent[]> {
        const res = this.formatQuality(quality)
        const q = query ? this.sanitizeTitle(query) : ""
        const qCombined = [q, res].filter(Boolean).join(" ").trim()

        return this.fetchTorrentsPaginated({
            cat: "2020",
            aid,
            q: qCombined,
            order,
            limit: 100,
            hq: bestReleases ? 1 : undefined,
        }, this.getMaxPages())
    }

    private searchByEID(eid: number, query: string, quality: string, order: string): Promise<AnimeToshoTorrent[]> {
        const res = this.formatQuality(quality)
        const q = query ? this.sanitizeTitle(query) : ""
        const qCombined = [q, res].filter(Boolean).join(" ").trim()

        return this.fetchTorrentsPaginated({
            cat: "2020",
            eid,
            q: qCombined,
            order,
            limit: 100,
        }, this.getMaxPages())
    }

    private buildSmartSearchQueries(opts: AnimeSmartSearchOptions): string[] {
        const { media, batch, episodeNumber, resolution } = opts
        const hasSingleEpisode = media.episodeCount === 1 || media.format === "MOVIE"

        let queryStr: string[] = []
        const allTitles = this.getAllTitles(media)
        const userQuery = this.sanitizeTitle(opts.query)
        // A query without a title matches every release
        if (!this.titleGroup(allTitles)) return []

        if (hasSingleEpisode) {
            let str = ""
            const qTitles = this.titleGroup(allTitles)
            str += qTitles

            if (userQuery) {
                str += " " + userQuery
            }
            if (resolution) {
                str += " " + this.formatQuality(resolution)
            }

            queryStr = [str]

        } else {
            if (!batch) { // Single episode search
                const qTitles = this.buildTitleString(opts)
                const qEpisodes = this.buildEpisodeString(opts)

                let str = ""
                str += qTitles
                if (userQuery) {
                    str += " " + userQuery
                }
                if (qEpisodes) {
                    str += " " + qEpisodes
                }
                if (resolution) {
                    str += " " + this.formatQuality(resolution)
                }

                queryStr.push(str)

                if (media.absoluteSeasonOffset && media.absoluteSeasonOffset > 0) {
                    const metadata = $habari.parse(media.romajiTitle || "")
                    const absoluteTitle = this.titleGroup([metadata.title])
                    let absoluteQueryStr = absoluteTitle

                    if (userQuery) {
                        absoluteQueryStr += " " + userQuery
                    }
                    const ep = episodeNumber + media.absoluteSeasonOffset
                    absoluteQueryStr += " " + this.buildEpisodeString({ ...opts, episodeNumber: ep })

                    if (resolution) {
                        absoluteQueryStr += " " + this.formatQuality(resolution)
                    }

                    if (absoluteTitle) queryStr = [`(${absoluteQueryStr}) | (${str})`]
                }
            } else { // Batch search
                let str = this.titleGroup([media.romajiTitle, media.englishTitle])
                if (userQuery) {
                    str += " " + userQuery
                }
                if (resolution) {
                    str += " " + this.formatQuality(resolution)
                }
                queryStr = [str]
            }
        }

        // NEW API DOESN'T SUPPORT S0 SEARCHING
        // Add "-S0" variant for each query (as in Go code)
        // const finalQueries: string[] = []
        // for (const q of queryStr) {
        //     finalQueries.push(q)
        //     finalQueries.push(q + " -S0")
        // }
        const finalQueries: string[] = []
        for (const q of queryStr) finalQueries.push(q)

        return finalQueries
    }

    private buildSmartSearchFallbackQueries(opts: AnimeSmartSearchOptions): string[] {
        const { media, batch, episodeNumber, resolution } = opts
        const userQuery = this.sanitizeTitle(opts.query)
        const quality = resolution ? this.formatQuality(resolution) : ""
        const singleEpisodeMedia = media.episodeCount === 1 || media.format === "MOVIE"
        const episode = batch || singleEpisodeMedia ? "" : this.buildEpisodeString(opts)
        const suffixes = (ep: string) => [[userQuery, ep, quality], [ep, quality], [ep]].map(terms => terms.filter(Boolean).join(" "))
        // Main titles first, then season aliases, other Latin aliases and non-Latin aliases
        const aliases = singleEpisodeMedia ? this.getAllTitles(media) : this.buildTitleAlternatives(opts)
        const rank = (title: string) => /\b(?:season\s+\d+|s\d+)\b/i.test(title) ? 0 : /[A-Za-z]/.test(title) ? 1 : 2
        const titles = [media.romajiTitle || "", media.englishTitle || "", ...[0, 1, 2].flatMap(r => aliases.filter(title => rank(title) === r))]
            .map(title => this.sanitizeTitle(title))
            .filter((title, i, all) => title && all.findIndex(other => other.toLowerCase() === title.toLowerCase()) === i)
        const jobs = [{ titles, suffixes: suffixes(episode) }]
        if (episode && media.absoluteSeasonOffset && media.absoluteSeasonOffset > 0) {
            const title = this.sanitizeTitle($habari.parse(media.romajiTitle || "").title || "")
            const absoluteEpisode = this.buildEpisodeString({ ...opts, episodeNumber: episodeNumber + media.absoluteSeasonOffset })
            if (title) jobs.unshift({ titles: [title], suffixes: suffixes(absoluteEpisode) })
        }

        // Pack titles into at most three queries within the 200-character limit
        const fallbackQueries: string[] = []
        for (const job of jobs) {
            let remaining = job.titles
            for (const suffix of job.suffixes) {
                const build = (group: string[]) => [this.titleGroup(group), suffix].filter(Boolean).join(" ")
                const fits = (group: string[]) => [...build(group)].length <= 200
                let group: string[] = []
                const flush = () => {
                    if (group.length && fallbackQueries.length < 3) {
                        fallbackQueries.push(build(group))
                        remaining = remaining.filter(title => !group.includes(title))
                    }
                    group = []
                }
                for (const title of remaining) {
                    if (group.length && !fits([...group, title])) flush()
                    if (fits([title])) group.push(title)
                }
                flush()
            }
        }

        return fallbackQueries
    }

    private formatQuality(quality: string): string {
        if (!quality) return ""
        const resNum = quality.replace(/[^\d]/g, "") // "1080p" -> "1080"
        if (!resNum) return quality

        // q = "1080 1080p WEB1080 WEB1080p BD1080 BD1080p"
        return `(${resNum}|${resNum}p|WEB${resNum}|WEB${resNum}p|BD${resNum}|BD${resNum}p)`
    }

    private sanitizeTitle(t: string): string {
        // Strip Latin diacritics and turn punctuation into spaces (Seanime's JS engine ignores Unicode property escapes)
        return (t || "").normalize("NFKD").replace(/([A-Za-z])[\u0300-\u036f]+/g, "$1").normalize("NFC")
            .replace(/[\u0000-\u002f\u003a-\u0040\u005b-\u0060\u007b-\u00bf\u00d7\u00f7\u2000-\u206f\u2190-\u2bff\u3000-\u3004\u3008-\u3020\u30fb]+/g, " ")
            .trim()
    }

    private titleGroup(titles: (string | null | undefined)[]): string {
        const clean = titles.map(title => this.sanitizeTitle(title || "")).filter((title, i, all) => title && all.findIndex(other => other.toLowerCase() === title.toLowerCase()) === i)
        return clean.length ? `(${clean.map(title => `"${title}"`).join(" | ")})` : ""
    }

    private getAllTitles(media: AnimeSmartSearchOptions["media"]): string[] {
        return [
            media.romajiTitle,
            media.englishTitle,
            ...(media.synonyms || []),
        ].filter(Boolean) as string[] // Filter out null/undefined/empty strings
    }

    private zeropad(v: number | string): string {
        return String(v).padStart(2, "0")
    }

    private normalizeTorrentTitle(title: string): string {
        return (title || "").normalize("NFKC")
            .replace(/[‐‑‒–—―−﹘﹣－]/g, "-")
            .replace(/[〜～]/g, "~")
            .replace(/_/g, " ").replace(/\s+/g, " ").trim()
    }

    private hasSingleEpisodeMarker(title: string): boolean {
        // Years in release metadata are not episode numbers.
        title = title.replace(/[\[({]\s*(?:19|20)\d{2}(?:\s*-\s*(?:19|20)\d{2})?\s*[\])}]/g, " ")
            .replace(/\b(?:19|20)\d{2}[-/.]\d{1,2}[-/.]\d{1,2}\b/g, " ")
            .replace(/\b\d{1,2}[-/.]\d{1,2}[-/.](?:\d{2}|(?:19|20)\d{2})\b/g, " ")
        return /\b(?:Season|Part|Cour)\s+\d{1,2}\s*-\s*\d{1,4}(?:v\d+)?\b/i.test(title) ||
            /\bS\d{1,2}[\s.-]*(?:E(?:P(?:ISODE)?)?|x)[\s.#-]*\d{1,4}(?:\.\d+)?(?:v\d+)?\b/i.test(title) ||
            /\b(?:Episode|EP|E)[\s.#-]*\d{1,4}(?:\.\d+)?(?:v\d+)?\b/i.test(title) ||
            /\bS\d{1,2}[\s.-]+\d{1,4}(?:\.\d+)?(?:v\d+)?\b/i.test(title) ||
            /(?:^|[\s\])}])-\s*\d{1,4}(?:\.\d+)?(?:v\d+)?\b/i.test(title) ||
            /[\[({]\s*\d{1,4}(?:\.\d+)?(?:v\d+)?\s*[\])}]/i.test(title) ||
            /(?:第\s*\d{1,4}(?:\.\d+)?\s*[話话集]|\d{1,4}\s*[話话])/u.test(title) ||
            // Padded releases also use "Title 01 [1080p]" without a dash.
            /\s0\d{1,3}(?:\.\d+)?(?:v\d+)?(?=\s*(?:[\[({]|$|\.(?:mkv|mp4|avi)$))/i.test(
                title.replace(/\b(?:Season|Part|Cour|Vol(?:ume)?\.?|Disc)\s*\d{1,4}\b/gi, ""),
            )
    }

    /** Only ascending episode ranges, with dates, technical data and season labels excluded. */
    private getEpisodeRanges(rawTitle: string): [number, number][] {
        const title = this.normalizeTorrentTitle(rawTitle)
            .replace(/\b(?:19|20)\d{2}[-/.]\d{1,2}[-/.]\d{1,2}\b/g, " ")
            .replace(/\b\d{1,2}[-/.]\d{1,2}[-/.](?:\d{2}|(?:19|20)\d{2})\b/g, " ")
            // "Season 2 - 12" and "Part 2 - 03" are not ranges.
            .replace(/\b(?:Season|Part|Cour|Vol(?:ume)?\.?|Disc)\s*\d{1,4}\b/gi, " ")
        const ranges: [number, number][] = []
        const repeatedSeason = /\bS(\d{1,2})[\s.-]*E(\d{1,4})(?:v\d+)?\s*(?:-|~|\.\.|to|through|thru)\s*S(\d{1,2})[\s.-]*E(\d{1,4})(?:v\d+)?\b/gi
        for (const match of title.matchAll(repeatedSeason)) {
            if (Number(match[1]) === Number(match[3]) && Number(match[4]) > Number(match[2])) ranges.push([Number(match[2]), Number(match[4])])
        }
        const number = "(\\d{1,4}(?:\\.\\d+)?)(?:v\\d+)?"
        const join = "\\s*(?:-|~|\\.\\.|to|through|thru|から)\\s*"
        const marked = new RegExp("\\b(?:S\\d{1,2}[\\s.-]*)?E(?:P(?:ISODES?)?|S)?[\\s.#-]*" + number +
            join + "(?:E(?:P(?:ISODES?)?|S)?[\\s.#-]*)?" + number + "(?![\\p{L}\\p{N}])", "giu")
        for (const match of title.matchAll(marked)) {
            const from = Number(match[1]), to = Number(match[2])
            if (to > from) ranges.push([from, to])
        }
        const eastAsian = /(?:第\s*)?(\d{1,4})\s*[話话集]?\s*(?:-|~|\.\.|から)\s*(?:第\s*)?(\d{1,4})\s*[話话集]/gu
        for (const match of title.matchAll(eastAsian)) {
            if (Number(match[2]) > Number(match[1])) ranges.push([Number(match[1]), Number(match[2])])
        }
        // Lookahead permits overlapping candidates, e.g. "86 - 01-12".
        const bare = new RegExp("(?=(^|[^\\p{L}\\p{N}.])" + number + join + number + "(?=$|[^\\p{L}\\p{N}.]|TV\\b))", "giu")
        const technical = new Set([144, 240, 360, 480, 540, 576, 720, 900, 1080, 1440, 2160, 4320])
        for (const match of title.matchAll(bare)) {
            const from = Number(match[2]), to = Number(match[3])
            if (to <= from) continue
            const start = (match.index || 0) + match[1].length
            const tail = title.slice(start)
            const span = tail.match(new RegExp("^" + number + join + number))![0]
            const prefix = title.slice(0, start)
            const suffix = title.slice(start + span.length)
            if (from >= 1900 && from <= 2099 && to >= 1900 && to <= 2099) continue
            if (technical.has(from) && technical.has(to)) continue
            if (/^\s*-?\s*(?:bits?|fps|hz|khz|mhz|mb|gb|kb|ch(?:annels?)?|audio|AAC|FLAC|AC3|EAC3|DTS|Opus)\b/i.test(suffix)) continue
            if (/\b(?:audio|AAC|FLAC|AC3|EAC3|DTS|Opus)\s*$/i.test(prefix)) continue
            if (/\b(?:Season|Part|Cour|Vol(?:ume)?\.?|Disc)\s*$/i.test(prefix)) continue
            // Numbers in the title itself ("86 - 100", "7 - 12") need an episode label.
            if (!prefix.replace(/^\s*(?:\[[^\]]*\]\s*)+/, "").trim() && !/^0\d/.test(match[2])) continue
            ranges.push([from, to])
        }
        return ranges
    }

    private isBatchTorrent(t: AnimeToshoTorrent, media: Media | null = null): boolean {
        if (t.is_seadex === true && !(media && (media.format === "MOVIE" || media.episodeCount === 1))) return true
        const title = this.normalizeTorrentTitle(t.title)
        if (!title) return false

        // Explicit ranges and batch labels take precedence over individual episode markers.
        if (this.getEpisodeRanges(title).length > 0) return true
        const multiSeason = /\bS(\d{1,2})(?:E\d{1,4})?\s*(-|~|\.\.|to|through|thru|\+|&)\s*S(\d{1,2})(?:E\d{1,4})?\b/gi
        for (const match of title.matchAll(multiSeason)) {
            if (/[+&]/.test(match[2]) ? Number(match[3]) !== Number(match[1]) : Number(match[3]) > Number(match[1])) return true
        }
        const seasons = /\bSeasons?\s+(\d{1,2})\s*(-|~|to|through|thru|\+|&)\s*(Seasons?\s+)?(\d{1,2})\b/gi
        for (const match of title.matchAll(seasons)) {
            if (!/^Seasons\b/i.test(match[0]) && !match[3]) continue
            if (/[+&]/.test(match[2]) ? Number(match[4]) !== Number(match[1]) : Number(match[4]) > Number(match[1])) return true
        }

        const list = /\b(?:S\d{1,2}[\s.-]*)?E(?:P(?:ISODES?)?|S)?[\s.#-]*(\d{1,4}(?:\.\d+)?)(?:v\d+)?\s*(?:,|\+|&|\/(?=\s*(?:S\d{1,2})?E))\s*(?:(?:S\d{1,2}[\s.-]*)?E(?:P(?:ISODES?)?|S)?[\s.#-]*)?(\d{1,4}(?:\.\d+)?)(?:v\d+)?\b/gi
        let match: RegExpExecArray | null
        while ((match = list.exec(title)) !== null) {
            if (Number(match[1]) !== Number(match[2])) return true
            // Revisit the second item so "E01, E01, E02" still finds E02.
            list.lastIndex = match.index + 1
        }
        const bareLists = /(?:^|[\s[(])(\d{1,4}(?:v\d+)?(?:\s*(?:,|\+|&)\s*\d{1,4}(?:v\d+)?)+)(?=$|[\s)\]])/gi
        for (const match of title.matchAll(bareLists)) {
            const prefix = title.slice(0, (match.index || 0) + match[0].indexOf(match[1]))
            const suffix = title.slice((match.index || 0) + match[0].length)
            if (/\b(?:audio|AAC|FLAC|AC3|EAC3|DTS|Opus)\s*$/i.test(prefix)) continue
            if (/^\s*(?:bits?|ch(?:annels?)?|audio|fps)\b/i.test(suffix)) continue
            if (new Set(match[1].split(/[,\+&]/).map(n => Number(n.trim().replace(/v\d+$/i, "")))).size > 1) return true
        }

        // A complete edition of a known one-episode work is still one episode.
        if (media && (media.format === "MOVIE" || media.episodeCount === 1)) return false

        // A bracketed release tag is stronger evidence than a word in the anime/episode title.
        if (/[\[({]\s*(?:batch|complete(?:d)?(?:\s+(?:series|season|collection))?|collection|pack|box\s*set)\s*[\])}]/i.test(title) ||
            /\b(?:batch|box\s*set|boxset|all\s+(?:episodes?|eps?|seasons?)|full\s+(?:series|season))\b/i.test(title) ||
            /(?:全集|合集|全巻|全編|一挙|まとめ|완결|전편|全\s*\d{1,4}\s*(?:話|话|集))/u.test(title)) return true
        for (const match of title.matchAll(/[\[({]\s*(\d{1,4})\s*(?:episodes|eps)\s*[\])}]/gi)) {
            if (Number(match[1]) > 1) return true
        }
        for (const match of title.matchAll(/[\[({]\s*(\d{1,3})[\s-]+(?:movie|film)\s+collection\s*[\])}]/gi)) {
            if (Number(match[1]) > 1) return true
        }

        const single = this.hasSingleEpisodeMarker(title)
        if (single) return false

        // A source-tagged whole-season release is conventional pack notation.
        // A season word alone can be an anime name; numbered movies/specials also need care.
        if (/\b(?:S\d{1,2}|Season\s+\d{1,2}|\d{1,2}(?:st|nd|rd|th)\s+Season)\b/i.test(title) &&
            /\b(?:BD|BDRip|Blu[ .-]?Ray|DVD|DVDRip|WEB|WEBRip|WEB[ .-]?DL)\b/i.test(title) &&
            !/\b(?:movies?|films?|specials?|OVAs?|ONAs?)\b/i.test(title)) return true

        // Bare "collection", "season", "part" and "final" can be part of an anime name.
        if (/\b(?:complete(?:d)?(?:\s+(?:series|season|collection))?|(?:series|season|episode)\s+(?:collection|pack))\b/i.test(title) ||
            /\b(?:S\d{1,2}|Season\s+\d{1,2}|TV)\s*(?:\+|&|,)\s*(?:OVAs?|ONAs?|Specials?|Movies?|Films?|Extras?)\b/i.test(title) ||
            /\b(?:Vol(?:ume)?s?|Discs?|Parts?|Cours?)\.?\s*\d{1,3}\s*(?:-|~|to|\+|&)\s*(?:(?:Vol(?:ume)?s?|Discs?|Parts?|Cours?)\.?\s*)?\d{1,3}\b/i.test(title)) return true

        // num_files includes subtitles, fonts, artwork and NFOs. It is not proof of a batch.
        // Ambiguous names stay available to episode searches; batch search can retain them separately.
        return false
    }

    private isBatchCandidate(t: AnimeToshoTorrent, media: Media): boolean {
        if (media.format === "MOVIE" || media.episodeCount === 1 || this.isBatchTorrent(t, media)) return true
        let title = this.normalizeTorrentTitle(t.title)
        // Compact "Season 1-3" / "S1-2" can mean a season range or an episode.
        // Retain these ambiguous multi-file results without asserting that they are batches.
        if (t.num_files > 1 && /\b(?:S|Season\s+|Part\s+)\d{1,2}-[1-9]\d?\b/i.test(title)) return true
        // Do not mistake numbers in known anime names ("Gundam 00") for episodes.
        for (const name of this.getAllTitles(media)) {
            const escaped = this.normalizeTorrentTitle(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
            if (escaped) title = title.replace(new RegExp("(^|[^\\p{L}\\p{N}])" + escaped + "(?=$|[^\\p{L}\\p{N}])", "giu"), "$1Anime")
        }
        // Preserve unlabeled packs without labeling an identified episode as a batch.
        return t.num_files > 1 && !this.hasSingleEpisodeMarker(title)
    }

    private buildEpisodeString(opts: AnimeSmartSearchOptions): string {
        if (opts.episodeNumber === -1) return ""
        const pEp = this.zeropad(opts.episodeNumber)
        // e.g. ("05"|"e5"|"ep5")
        return `("${pEp}"|"e${opts.episodeNumber}"|"ep${opts.episodeNumber}")`
    }

    private buildTitleString(opts: AnimeSmartSearchOptions): string {
        return this.titleGroup(this.buildTitleAlternatives(opts))
    }

    private buildTitleAlternatives(opts: AnimeSmartSearchOptions): string[] {
        const media = opts.media
        const romTitle = this.sanitizeTitle(media.romajiTitle || "")
        const engTitle = this.sanitizeTitle(media.englishTitle || "")

        let season = 0
        let titles: string[] = []

        // create titles by extracting season/part info
        this.getAllTitles(media).forEach(title => {
            const [s, cTitle] = this.extractSeasonNumber(title)
            if (s !== 0) season = s
            if (cTitle) titles.push(this.sanitizeTitle(cTitle))
        })

        // Check season from synonyms, only update season if it's still 0
        if (season === 0) {
            (media.synonyms || []).forEach(synonym => {
                const [s, _] = this.extractSeasonNumber(synonym)
                if (s !== 0) season = s
            })
        }

        // add romaji and english titles to the title list
        titles.push(romTitle)
        if (engTitle) titles.push(engTitle)

        // convert III and II to season
        if (season === 0) {
            if (/\siii\b/i.test(romTitle) || (engTitle && /\siii\b/i.test(engTitle))) season = 3
            else if (/\sii\b/i.test(romTitle) || (engTitle && /\sii\b/i.test(engTitle))) season = 2
        }

        // also, split titles by colon
        [romTitle, engTitle].filter(Boolean).forEach(title => {
            const split = title.split(":")
            if (split.length > 1 && split[0].length > 8) {
                titles.push(split[0])
            }
        })

        // clean titles
        titles = titles.map(title => {
            let clean = title.replace(/:/g, " ").replace(/-/g, " ").trim()
            clean = clean.replace(/\s+/g, " ").toLowerCase()
            if (season !== 0) {
                clean = clean.replace(/\siii\b/gi, "").replace(/\sii\b/gi, "")
            }
            return clean.trim()
        })

        titles = [...new Set(titles.filter(Boolean))] // Unique, non-empty titles

        let shortestTitle = titles.reduce((shortest, current) =>
            current.length < shortest.length ? current : shortest, titles[0] || "")

        // Season part
        let seasonBuff = ""
        if (season > 0) {
            const pS = this.zeropad(season)
            seasonBuff = [
                `"${shortestTitle} season ${season}"`,
                `"${shortestTitle} season ${pS}"`,
                `"${shortestTitle} s${season}"`,
                `"${shortestTitle} s${pS}"`,
            ].join(" | ")
        }

        const qTitles = titles.map(t => `"${t}"`)
        if (seasonBuff) {
            qTitles.push(...seasonBuff.split(" | "))
        }

        return qTitles
    }

    private extractSeasonNumber(title: string): [number, string] {
        const match = title.match(/\b(season|s)\s*(\d{1,2})\b/i)
        if (match && match[2]) {
            const cleanTitle = title.replace(match[0], "").trim()
            return [parseInt(match[2]), cleanTitle]
        }
        return [0, title]
    }

    private torrentSliceToAnimeTorrentSlice(torrents: AnimeToshoTorrent[],
        confirmed: boolean,
        media: AnimeSmartSearchOptions["media"] | null,
        confirmedEpisodeNumber?: number,
    ): AnimeTorrent[] {
        return torrents.map(torrent => {
            const t = this.toAnimeTorrent(torrent, media)
            t.confirmed = confirmed
            if (confirmedEpisodeNumber !== undefined && !t.isBatch) t.episodeNumber = confirmedEpisodeNumber
            return t
        })
    }

    private toAnimeTorrent(t: AnimeToshoTorrent, media: AnimeSmartSearchOptions["media"] | null): AnimeTorrent {
        const metadata = $habari.parse(t.title)

        // Convert UNIX timestamp to ISO string
        const date = new Date(t.timestamp * 1000)
        const formattedDate = Number.isFinite(date.getTime()) ? date.toISOString() : ""

        const isBatch = this.isBatchTorrent(t, media)
        let episode = -1

        if (metadata.episode_number && metadata.episode_number.length === 1) {
            const parsedEpisode = Number(metadata.episode_number[0])
            episode = metadata.episode_number[0].trim() && Number.isFinite(parsedEpisode) ? parsedEpisode : -1
        }

        // Force set episode number to 1 if it's a movie or single-episode and the torrent isn't a batch
        if (!isBatch && episode === -1 && media && (media.episodeCount === 1 || media.format === "MOVIE")) {
            episode = 1
        }

        // If it's a batch, don't assign an episode number
        if (isBatch) {
            episode = -1
        }

        return {
            name: t.title,
            date: formattedDate,
            size: t.total_size,
            formattedSize: this.bytesToHuman(t.total_size),
            seeders: t.seeders,
            leechers: t.leechers,
            downloadCount: t.torrent_downloaded_count,
            link: t.link,
            downloadUrl: t.torrent_url,
            magnetLink: t.magnet_uri,
            infoHash: t.info_hash,
            resolution: metadata.video_resolution || "",
            isBatch: isBatch,
            episodeNumber: episode,
            releaseGroup: metadata.release_group || "",
            isBestRelease: t.is_seadex === true,
            confirmed: false,     // Will be set in torrentSliceToAnimeTorrentSlice
        }
    }

    private bytesToHuman(bytes: number): string {
        if (bytes === 0) return "0 Bytes"
        const k = 1024
        const sizes = ["Bytes", "KiB", "MiB", "GiB", "TiB"]
        const i = Math.floor(Math.log(bytes) / Math.log(k))
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i]
    }
}
