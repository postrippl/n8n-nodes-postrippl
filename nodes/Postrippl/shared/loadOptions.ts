import type { ILoadOptionsFunctions, INodePropertyOptions } from 'n8n-workflow';
import { requestPath } from 'n8n-workflow';
import { platformName } from './helpers';
import { postripplApiRequest } from './transport';

export interface SocialAccount {
	id: string;
	platform: string;
	username: string;
	profileUrl: string | null;
	isActive: boolean | null;
	boards?: Array<{ id: string; name: string }>;
	boardsError?: string;
}

export async function listAccounts(this: ILoadOptionsFunctions): Promise<SocialAccount[]> {
	const accounts = (await postripplApiRequest.call(this, 'GET', requestPath`/accounts`)) as unknown;
	return Array.isArray(accounts) ? (accounts as SocialAccount[]) : [];
}

/** Connected accounts as "Platform · username". */
export async function getAccounts(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const accounts = await listAccounts.call(this);
	return accounts.map((account) => ({
		name: `${platformName(account.platform)} · ${account.username}${
			account.isActive === false ? ' (reconnect in Postrippl)' : ''
		}`,
		value: account.id,
		description: account.profileUrl ?? undefined,
	}));
}

/** Boards of every connected Pinterest account. */
export async function getPinterestBoards(
	this: ILoadOptionsFunctions,
): Promise<INodePropertyOptions[]> {
	const accounts = await listAccounts.call(this);
	const pinterest = accounts.filter((account) => account.platform === 'pinterest');
	const showAccount = pinterest.length > 1;
	return pinterest.flatMap((account) =>
		(account.boards ?? []).map((board) => ({
			name: showAccount ? `${board.name} (${account.username})` : board.name,
			value: board.id,
		})),
	);
}
