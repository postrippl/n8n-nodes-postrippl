import type { INodeProperties } from 'n8n-workflow';

const showFor = (operation: string[]) => ({
	show: { resource: ['post'], operation },
});

export const postOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['post'] } },
		options: [
			{
				name: 'Create',
				value: 'create',
				description: 'Publish, schedule or draft a post on your social accounts',
				action: 'Create a post',
			},
			{
				name: 'Delete',
				value: 'delete',
				description: 'Delete a post and cancel its pending publishes',
				action: 'Delete a post',
			},
			{
				name: 'Get',
				value: 'get',
				description: 'Get a post with its status on each platform',
				action: 'Get a post',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Get many posts, newest scheduled first',
				action: 'Get many posts',
			},
		],
		default: 'create',
	},
];

const createFields: INodeProperties[] = [
	{
		displayName: 'Account Names or IDs',
		name: 'accountIds',
		type: 'multiOptions',
		typeOptions: { loadOptionsMethod: 'getAccounts' },
		required: true,
		default: [],
		displayOptions: showFor(['create']),
		description:
			'The social accounts to post to. Connect more in Postrippl under Accounts. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	},
	{
		displayName: 'Caption',
		name: 'caption',
		type: 'string',
		typeOptions: { rows: 4 },
		default: '',
		displayOptions: showFor(['create']),
		description:
			'The post text. Required for text-only posts and on YouTube, where the first line becomes the video title.',
	},
	{
		displayName: 'When',
		name: 'when',
		type: 'options',
		options: [
			{ name: 'Publish Now', value: 'now' },
			{ name: 'Schedule', value: 'schedule' },
			{ name: 'Save as Draft', value: 'draft' },
		],
		default: 'now',
		displayOptions: showFor(['create']),
		description: 'Whether to publish right away, at a set time, or keep it as a draft in Postrippl',
	},
	{
		displayName: 'Scheduled For',
		name: 'scheduledFor',
		type: 'dateTime',
		required: true,
		default: '',
		displayOptions: { show: { resource: ['post'], operation: ['create'], when: ['schedule'] } },
		description:
			"When to publish, in the workflow's time zone. Must be in the future, up to a year ahead.",
	},
	{
		displayName: 'Media URLs',
		name: 'mediaUrls',
		type: 'string',
		default: '',
		placeholder: 'https://example.com/photo.jpg',
		displayOptions: showFor(['create']),
		description:
			'Public links to up to 4 images, or 1 video, separated by commas. Leave empty for a text post.',
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor(['create']),
		options: [
			{
				displayName: 'Binary Fields',
				name: 'binaryProperties',
				type: 'string',
				default: 'data',
				description:
					'Names of the input binary fields that hold images or a video to upload, separated by commas. Counts toward the limit of 4 images or 1 video.',
			},
			{
				displayName: 'Pinterest Board Name or ID',
				name: 'pinterestBoardId',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getPinterestBoards' },
				default: '',
				description:
					'Required when posting to a Pinterest account. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Pinterest Link',
				name: 'pinterestLink',
				type: 'string',
				default: '',
				placeholder: 'https://example.com/page',
				description: 'The web page the pin opens when clicked, as a full https:// address',
			},
			{
				displayName: 'Pinterest Title',
				name: 'pinterestTitle',
				type: 'string',
				default: '',
				description: "The pin's title, up to 100 characters. The caption becomes its description.",
			},
			{
				displayName: 'Send to TikTok Drafts',
				name: 'tiktokDrafts',
				type: 'boolean',
				default: false,
				description:
					'Whether to send the post to your TikTok inbox to finish in the TikTok app, instead of posting it',
			},
			{
				displayName: 'TikTok Privacy',
				name: 'tiktokPrivacy',
				type: 'options',
				options: [
					{ name: 'Everyone', value: 'PUBLIC_TO_EVERYONE' },
					{ name: 'Followers', value: 'FOLLOWER_OF_CREATOR' },
					{ name: 'Friends (People You Follow Back)', value: 'MUTUAL_FOLLOW_FRIENDS' },
					{ name: 'Only Me', value: 'SELF_ONLY' },
				],
				default: 'SELF_ONLY',
				description:
					"Who can see the post on TikTok. Required when posting to a TikTok account. Private TikTok accounts can't use Everyone.",
			},
		],
	},
	{
		displayName: 'Captions per Account',
		name: 'platformCaptions',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Add Caption',
		default: {},
		displayOptions: showFor(['create']),
		description: 'A different caption for some accounts. The others use the main caption.',
		options: [
			{
				displayName: 'Caption',
				name: 'captions',
				values: [
					{
						displayName: 'Account Name or ID',
						name: 'accountId',
						type: 'options',
						typeOptions: { loadOptionsMethod: 'getAccounts' },
						default: '',
						description:
							'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
					},
					{
						displayName: 'Caption',
						name: 'caption',
						type: 'string',
						typeOptions: { rows: 3 },
						default: '',
					},
				],
			},
		],
	},
];

const postIdField: INodeProperties = {
	displayName: 'Post ID',
	name: 'postId',
	type: 'string',
	required: true,
	default: '',
	displayOptions: showFor(['get', 'delete']),
	description: 'The ID of the post, as returned when it was created',
};

const getAllFields: INodeProperties[] = [
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		displayOptions: showFor(['getAll']),
		description: 'Whether to return all results or only up to a given limit',
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		displayOptions: { show: { resource: ['post'], operation: ['getAll'], returnAll: [false] } },
		description: 'Max number of results to return',
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: showFor(['getAll']),
		options: [
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				options: [
					{ name: 'All', value: 'all' },
					{ name: 'Draft', value: 'draft' },
					{ name: 'Failed', value: 'failed' },
					{ name: 'Published', value: 'published' },
					{ name: 'Scheduled', value: 'scheduled' },
				],
				default: 'all',
			},
		],
	},
];

export const postFields: INodeProperties[] = [...createFields, postIdField, ...getAllFields];
