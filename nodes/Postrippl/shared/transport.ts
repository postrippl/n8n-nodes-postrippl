import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	IPollFunctions,
	JsonObject,
	RequestPath,
	WithRequestTarget,
} from 'n8n-workflow';
import { NodeApiError, requestUrl } from 'n8n-workflow';

export const API_BASE_URL = 'https://postrippl.com/api/v1';

type PostripplContext = IExecuteFunctions | ILoadOptionsFunctions | IPollFunctions;

/** The `{ error }` message Postrippl's API answers with, if the failure carries one. */
export function apiErrorMessage(error: unknown): string | undefined {
	const candidates: unknown[] = [];
	if (error && typeof error === 'object') {
		const err = error as IDataObject & {
			response?: { data?: unknown; body?: unknown };
			cause?: { response?: { data?: unknown } };
		};
		candidates.push(
			err.response?.data,
			err.response?.body,
			err.cause?.response?.data,
			err.description,
		);
	}
	for (const candidate of candidates) {
		let body = candidate;
		if (typeof body === 'string') {
			try {
				body = JSON.parse(body);
			} catch {
				continue;
			}
		}
		if (body && typeof body === 'object' && typeof (body as IDataObject).error === 'string') {
			return (body as IDataObject).error as string;
		}
	}
	return undefined;
}

/**
 * A request to Postrippl's public API, signed with the Postrippl API credential.
 * Only Postrippl gets the key: uploads to storage go through `uploadToStorage`.
 */
export async function postripplApiRequest(
	this: PostripplContext,
	method: IHttpRequestMethods,
	path: RequestPath,
	body?: IDataObject,
	qs: IDataObject = {},
	itemIndex?: number,
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<any> {
	const options: WithRequestTarget<IHttpRequestOptions> = {
		method,
		url: requestUrl`${API_BASE_URL}${path}`,
		qs,
		json: true,
	};
	if (body !== undefined) {
		options.body = body;
	}

	try {
		return await this.helpers.httpRequestWithAuthentication.call(this, 'postripplApi', options);
	} catch (error) {
		const message = apiErrorMessage(error);
		// n8n already wraps the failure in a NodeApiError, and wrapping that again
		// returns it as it is, without our message. So wrap what caused it.
		const source = error instanceof NodeApiError ? (error.cause ?? error) : error;
		const status = (source as { response?: { status?: number } }).response?.status;
		throw new NodeApiError(this.getNode(), source as JsonObject, {
			itemIndex,
			...(message ? { message } : {}),
			...(status === 401
				? {
						description:
							'Create a new API key in Postrippl under Settings > API and update the credential.',
					}
				: {}),
		});
	}
}
