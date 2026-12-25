import type { IDataObject } from 'n8n-workflow';
import { toDate } from './dates';

/** Postrippl takes up to 4 images, or 1 video, per post. */
export const MAX_MEDIA_FILES = 4;

export const PLATFORM_NAMES: Record<string, string> = {
	instagram: 'Instagram',
	tiktok: 'TikTok',
	youtube: 'YouTube',
	x: 'X',
	linkedin: 'LinkedIn',
	facebook: 'Facebook',
	threads: 'Threads',
	pinterest: 'Pinterest',
	bluesky: 'Bluesky',
	discord: 'Discord',
};

export function platformName(platform: string): string {
	return PLATFORM_NAMES[platform] ?? platform;
}

/** A list parameter as strings: accepts an array, or text separated by commas or new lines. */
export function toList(value: unknown): string[] {
	if (value === undefined || value === null || value === '') {
		return [];
	}
	const items = Array.isArray(value) ? value : String(value).split(/[\n,]/);
	return items.map((item) => String(item).trim()).filter((item) => item.length > 0);
}

export type PublishMode = 'now' | 'schedule' | 'draft';

export interface PostOptions {
	pinterestBoardId?: string;
	pinterestLink?: string;
	pinterestTitle?: string;
	tiktokPrivacy?: string;
	tiktokDrafts?: boolean;
}

export interface PostInput {
	accountIds: string[];
	caption: string;
	when: PublishMode;
	scheduledFor?: string;
	/** The workflow's time zone, for a `scheduledFor` that doesn't name one. */
	timezone: string;
	mediaUrls: string[];
	platformCaptions: Array<{ accountId?: string; caption?: string }>;
	options: PostOptions;
}

/**
 * The JSON body for `POST /posts`. Throws an Error with a message people can
 * act on when the input can't make a valid post.
 */
export function buildPostBody(input: PostInput, now: Date = new Date()): IDataObject {
	if (input.accountIds.length === 0 && input.when !== 'draft') {
		throw new Error('Pick at least one account to post to, or save the post as a draft.');
	}
	if (input.mediaUrls.length > MAX_MEDIA_FILES) {
		throw new Error(`A post can have at most ${MAX_MEDIA_FILES} images, or 1 video.`);
	}

	const body: IDataObject = {
		accountIds: input.accountIds,
		caption: input.caption,
	};

	if (input.when === 'now') {
		body.postNow = true;
	} else if (input.when === 'draft') {
		body.isDraft = true;
	} else {
		if (!input.scheduledFor) {
			throw new Error('Set "Scheduled For", or choose to publish now.');
		}
		const at = toDate(input.scheduledFor, input.timezone);
		if (Number.isNaN(at.getTime())) {
			throw new Error(`"Scheduled For" is not a date: ${input.scheduledFor}`);
		}
		if (at.getTime() <= now.getTime()) {
			throw new Error('"Scheduled For" must be in the future.');
		}
		body.scheduledFor = at.toISOString();
	}

	if (input.mediaUrls.length > 0) {
		body.mediaUrls = input.mediaUrls;
	}

	const platformCaptions: Record<string, string> = {};
	for (const entry of input.platformCaptions) {
		if (entry.accountId && entry.caption) {
			platformCaptions[entry.accountId] = entry.caption;
		}
	}
	if (Object.keys(platformCaptions).length > 0) {
		body.platformCaptions = platformCaptions;
	}

	const { options } = input;
	if (options.pinterestBoardId) body.pinterestBoardId = options.pinterestBoardId;
	if (options.pinterestTitle) body.pinterestTitle = options.pinterestTitle;
	if (options.pinterestLink) body.pinterestLink = options.pinterestLink;
	if (options.tiktokPrivacy) body.tiktokPrivacy = options.tiktokPrivacy;
	if (options.tiktokDrafts) body.tiktokDrafts = true;

	return body;
}

const EXTENSIONS: Record<string, string> = {
	'image/jpeg': 'jpg',
	'image/png': 'png',
	'image/gif': 'gif',
	'image/webp': 'webp',
	'video/mp4': 'mp4',
	'video/quicktime': 'mov',
	'video/webm': 'webm',
};

/** The file's type from its first bytes, for binary data n8n stored without one. */
export function sniffMediaType(bytes: Uint8Array): string | undefined {
	const head = Buffer.from(bytes.subarray(0, 12));
	const hex = head.toString('hex');
	const ascii = head.toString('latin1');
	if (hex.startsWith('ffd8ff')) return 'image/jpeg';
	if (hex.startsWith('89504e47')) return 'image/png';
	if (ascii.startsWith('GIF8')) return 'image/gif';
	if (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP') return 'image/webp';
	if (ascii.slice(4, 8) === 'ftyp') {
		return ascii.slice(8, 10) === 'qt' ? 'video/quicktime' : 'video/mp4';
	}
	if (hex.startsWith('1a45dfa3')) return 'video/webm';
	return undefined;
}

/** The MIME type to upload a file as, or undefined when it isn't an image or video. */
export function mediaTypeFor(declared: string | undefined, bytes: Uint8Array): string | undefined {
	const type = (declared ?? '').split(';')[0].trim().toLowerCase();
	if (type.startsWith('image/') || type.startsWith('video/')) {
		return type;
	}
	return sniffMediaType(bytes);
}

/** A file name with an extension that matches its type. */
export function uploadFileName(fileName: string | undefined, type: string, index: number): string {
	if (fileName && /\.[a-z0-9]+$/i.test(fileName)) {
		return fileName;
	}
	const base = fileName || `n8n-${index + 1}`;
	return `${base}.${EXTENSIONS[type] ?? type.split('/')[1] ?? 'bin'}`;
}

/** One platform result from `GET /entries`. */
export interface PostEntry extends IDataObject {
	id: string;
	updatedAt: string;
}

/** What the trigger remembers between polls. */
export interface TriggerState {
	/** `updatedAt` of the newest entry already emitted. */
	lastUpdatedAt?: string;
	/** Ids already emitted at `lastUpdatedAt` or later, so a tie isn't emitted twice. */
	seenIds?: string[];
}

/**
 * The entries a poll should emit, oldest first, and the state to keep.
 * `entries` are newest first, as the API returns them. Anything that changed
 * before `lastUpdatedAt` was already handled, so it's skipped.
 */
export function selectNewEntries(
	entries: PostEntry[],
	state: TriggerState,
): { fresh: PostEntry[]; state: TriggerState } {
	const since = state.lastUpdatedAt ? Date.parse(state.lastUpdatedAt) : Number.NEGATIVE_INFINITY;
	const seen = new Set(state.seenIds ?? []);

	const fresh = entries.filter((entry) => {
		const at = Date.parse(entry.updatedAt);
		if (Number.isNaN(at) || at < since) return false;
		return !seen.has(entry.id);
	});

	if (fresh.length === 0) {
		return { fresh, state };
	}

	const newest = fresh.reduce((latest, entry) =>
		Date.parse(entry.updatedAt) > Date.parse(latest.updatedAt) ? entry : latest,
	);
	const newestAt = Date.parse(newest.updatedAt);
	const keep = new Set<string>();
	for (const entry of [...fresh, ...entries]) {
		if (Date.parse(entry.updatedAt) >= newestAt) keep.add(entry.id);
	}
	if (newestAt === since) {
		for (const id of seen) keep.add(id);
	}

	return {
		fresh: [...fresh].reverse(),
		state: { lastUpdatedAt: new Date(newestAt).toISOString(), seenIds: [...keep] },
	};
}
