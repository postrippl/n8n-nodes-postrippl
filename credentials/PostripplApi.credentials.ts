import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class PostripplApi implements ICredentialType {
	name = 'postripplApi';

	displayName = 'Postrippl API';

	icon: Icon = { light: 'file:../icons/postrippl.svg', dark: 'file:../icons/postrippl.dark.svg' };

	documentationUrl =
		'https://github.com/postrippl/n8n-nodes-postrippl?tab=readme-ov-file#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			placeholder: 'pr_...',
			description:
				'Create one in Postrippl under Settings > API (https://postrippl.com/posts?settings=api)',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://postrippl.com/api/v1',
			url: '/me',
			method: 'GET',
		},
	};
}
