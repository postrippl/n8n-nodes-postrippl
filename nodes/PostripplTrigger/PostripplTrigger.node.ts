import type {
	IDataObject,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	IPollFunctions,
} from 'n8n-workflow';
import { NodeConnectionTypes, requestPath } from 'n8n-workflow';
import {
	platformName,
	selectNewEntries,
	type PostEntry,
	type TriggerState,
} from '../Postrippl/shared/helpers';
import { postripplApiRequest } from '../Postrippl/shared/transport';

/** Entries the API returns per page; it accepts at most 50. */
const PAGE_SIZE = 50;
/** Pages read per poll, so a long outage can't turn one poll into hundreds of requests. */
const MAX_PAGES = 10;

export class PostripplTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Postrippl Trigger',
		name: 'postripplTrigger',
		icon: { light: 'file:../../icons/postrippl.svg', dark: 'file:../../icons/postrippl.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["event"] === "failed" ? "Post failed" : "Post published"}}',
		description:
			'Publish and schedule social media posts, and start workflows when a post goes live or fails',
		defaults: {
			name: 'Postrippl Trigger',
		},
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'postripplApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Event',
				name: 'event',
				type: 'options',
				options: [
					{
						name: 'Post Published',
						value: 'published',
						description: 'A post went live on a platform. Fires once per platform.',
					},
					{
						name: 'Post Failed',
						value: 'failed',
						description: 'A post could not be published on a platform. Fires once per platform.',
					},
				],
				default: 'published',
			},
		],
	};

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const status = this.getNodeParameter('event') as string;
		const staticData = this.getWorkflowStaticData('node') as TriggerState & IDataObject;
		const isManual = this.getMode() === 'manual';

		// A test run shows the latest result, so its fields can be mapped.
		if (isManual) {
			const page = await fetchEntries.call(this, status, 1);
			return page.entries.length > 0
				? [this.helpers.returnJsonArray(page.entries.map(withPlatformName))]
				: null;
		}

		// The first poll after activation only marks where to start: results
		// from before the workflow was turned on don't fire it.
		if (!staticData.lastUpdatedAt) {
			const page = await fetchEntries.call(this, status, 1);
			const { state } = selectNewEntries(page.entries, {});
			staticData.lastUpdatedAt = state.lastUpdatedAt ?? new Date().toISOString();
			staticData.seenIds = state.seenIds ?? [];
			return null;
		}

		const since = Date.parse(staticData.lastUpdatedAt);
		const entries: PostEntry[] = [];
		let cursor: string | undefined;
		for (let pageCount = 0; pageCount < MAX_PAGES; pageCount++) {
			const page = await fetchEntries.call(this, status, PAGE_SIZE, cursor);
			entries.push(...page.entries);
			const oldest = page.entries[page.entries.length - 1];
			cursor = page.nextCursor ?? undefined;
			if (!cursor || !oldest || Date.parse(oldest.updatedAt) < since) break;
		}

		const { fresh, state } = selectNewEntries(entries, {
			lastUpdatedAt: staticData.lastUpdatedAt,
			seenIds: staticData.seenIds,
		});
		staticData.lastUpdatedAt = state.lastUpdatedAt;
		staticData.seenIds = state.seenIds;

		if (fresh.length === 0) return null;
		return [this.helpers.returnJsonArray(fresh.map(withPlatformName))];
	}
}

async function fetchEntries(
	this: IPollFunctions,
	status: string,
	limit: number,
	cursor?: string,
): Promise<{ entries: PostEntry[]; nextCursor?: string | null }> {
	const qs: IDataObject = { status, limit };
	if (cursor) qs.cursor = cursor;
	const page = (await postripplApiRequest.call(
		this,
		'GET',
		requestPath`/entries`,
		undefined,
		qs,
	)) as { entries?: PostEntry[]; nextCursor?: string | null };
	return { entries: page.entries ?? [], nextCursor: page.nextCursor };
}

function withPlatformName(entry: PostEntry): IDataObject {
	return { ...entry, platformName: platformName(String(entry.platform ?? '')) };
}
