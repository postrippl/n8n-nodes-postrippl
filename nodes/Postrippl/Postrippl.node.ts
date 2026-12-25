import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError, requestPath } from 'n8n-workflow';
import { accountFields, accountOperations } from './resources/account';
import { postFields, postOperations } from './resources/post';
import { buildPostBody, toList, type PostOptions, type PublishMode } from './shared/helpers';
import { getAccounts, getPinterestBoards } from './shared/loadOptions';
import { uploadBinaryFiles } from './shared/media';
import { postripplApiRequest } from './shared/transport';

/** Posts the API returns per page; it accepts at most 50. */
const PAGE_SIZE = 50;

export class Postrippl implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Postrippl',
		name: 'postrippl',
		icon: { light: 'file:../../icons/postrippl.svg', dark: 'file:../../icons/postrippl.dark.svg' },
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Publish, schedule or draft posts on Instagram, TikTok, YouTube, X, LinkedIn, Facebook, Threads, Pinterest, Bluesky and Discord',
		defaults: {
			name: 'Postrippl',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'postripplApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Account', value: 'account' },
					{ name: 'Post', value: 'post' },
				],
				default: 'post',
			},
			...postOperations,
			...postFields,
			...accountOperations,
			...accountFields,
		],
	};

	methods = {
		loadOptions: {
			getAccounts,
			getPinterestBoards,
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				let results: IDataObject[];

				if (resource === 'post' && operation === 'create') {
					results = [await createPost.call(this, i)];
				} else if (resource === 'post' && operation === 'get') {
					const postId = this.getNodeParameter('postId', i) as string;
					results = [
						await postripplApiRequest.call(
							this,
							'GET',
							requestPath`/posts/${postId}`,
							undefined,
							{},
							i,
						),
					];
				} else if (resource === 'post' && operation === 'delete') {
					const postId = this.getNodeParameter('postId', i) as string;
					const response = (await postripplApiRequest.call(
						this,
						'DELETE',
						requestPath`/posts/${postId}`,
						undefined,
						{},
						i,
					)) as IDataObject;
					results = [{ deleted: true, postId, ...response }];
				} else if (resource === 'post' && operation === 'getAll') {
					results = await getManyPosts.call(this, i);
				} else if (resource === 'account' && operation === 'getAll') {
					const accounts = (await postripplApiRequest.call(
						this,
						'GET',
						requestPath`/accounts`,
						undefined,
						{},
						i,
					)) as IDataObject[];
					const returnAll = this.getNodeParameter('returnAll', i) as boolean;
					const list = Array.isArray(accounts) ? accounts : [];
					results = returnAll ? list : list.slice(0, this.getNodeParameter('limit', i) as number);
				} else {
					throw new NodeOperationError(
						this.getNode(),
						`The operation "${operation}" is not supported for "${resource}"`,
						{ itemIndex: i },
					);
				}

				returnData.push(...results.map((json) => ({ json, pairedItem: { item: i } })));
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				// Both constructors hand back an error that is already theirs unchanged.
				if (error instanceof NodeApiError) {
					throw new NodeApiError(this.getNode(), error as unknown as JsonObject, { itemIndex: i });
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}

		return [returnData];
	}
}

async function createPost(this: IExecuteFunctions, i: number): Promise<IDataObject> {
	const when = this.getNodeParameter('when', i) as PublishMode;
	const additional = this.getNodeParameter('additionalFields', i, {}) as IDataObject;
	const captions = this.getNodeParameter('platformCaptions.captions', i, []) as Array<{
		accountId?: string;
		caption?: string;
	}>;

	const linkedMedia = toList(this.getNodeParameter('mediaUrls', i, ''));
	const binaryProperties = toList(additional.binaryProperties);
	if (linkedMedia.length + binaryProperties.length > 4) {
		throw new NodeOperationError(this.getNode(), 'A post can have at most 4 images, or 1 video', {
			itemIndex: i,
		});
	}

	let body: IDataObject;
	try {
		body = buildPostBody({
			accountIds: toList(this.getNodeParameter('accountIds', i)),
			caption: this.getNodeParameter('caption', i, '') as string,
			when,
			scheduledFor:
				when === 'schedule' ? (this.getNodeParameter('scheduledFor', i) as string) : undefined,
			timezone: this.getTimezone(),
			mediaUrls: linkedMedia,
			platformCaptions: captions,
			options: additional as PostOptions,
		});
	} catch (error) {
		throw new NodeOperationError(this.getNode(), (error as Error).message, { itemIndex: i });
	}

	// Upload files only once the rest of the post is known to be valid.
	const uploaded = await uploadBinaryFiles.call(this, i, binaryProperties);
	if (uploaded.length > 0) {
		body.mediaUrls = [...linkedMedia, ...uploaded];
	}

	const response = (await postripplApiRequest.call(
		this,
		'POST',
		requestPath`/posts`,
		body,
		{},
		i,
	)) as IDataObject;
	return {
		id: response.postId ?? response.draftId ?? null,
		...response,
		postsUrl: 'https://postrippl.com/posts',
	};
}

async function getManyPosts(this: IExecuteFunctions, i: number): Promise<IDataObject[]> {
	const returnAll = this.getNodeParameter('returnAll', i) as boolean;
	const limit = returnAll
		? Number.POSITIVE_INFINITY
		: (this.getNodeParameter('limit', i) as number);
	const filters = this.getNodeParameter('filters', i, {}) as IDataObject;

	const posts: IDataObject[] = [];
	let cursor: string | undefined;
	do {
		const qs: IDataObject = {
			limit: Math.min(PAGE_SIZE, limit - posts.length),
		};
		if (filters.status && filters.status !== 'all') qs.filter = filters.status;
		if (cursor) qs.cursor = cursor;

		const page = (await postripplApiRequest.call(
			this,
			'GET',
			requestPath`/posts`,
			undefined,
			qs,
			i,
		)) as { posts?: IDataObject[]; nextCursor?: string | null };
		posts.push(...(page.posts ?? []));
		cursor = page.nextCursor ?? undefined;
	} while (cursor && posts.length < limit);

	return posts.slice(0, limit);
}
