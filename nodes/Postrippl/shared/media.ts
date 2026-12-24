import type { IExecuteFunctions } from 'n8n-workflow';
import { NodeOperationError, requestPath } from 'n8n-workflow';
import { mediaTypeFor, uploadFileName } from './helpers';
import { postripplApiRequest } from './transport';

interface UploadSlot {
	uploadUrl: string;
	mediaUrl: string;
}

/**
 * Uploads the item's binary files to Postrippl and returns their media URLs.
 * Postrippl answers with short-lived storage URLs; each file is PUT there with
 * exactly the Content-Type it was announced with (the URL's signature covers
 * it) and without the API key, which only goes to Postrippl.
 */
export async function uploadBinaryFiles(
	this: IExecuteFunctions,
	itemIndex: number,
	binaryProperties: string[],
): Promise<string[]> {
	if (binaryProperties.length === 0) {
		return [];
	}

	const files: Array<{ name: string; type: string; bytes: Buffer }> = [];
	for (const [index, property] of binaryProperties.entries()) {
		const binary = this.helpers.assertBinaryData(itemIndex, property);
		const bytes = await this.helpers.getBinaryDataBuffer(itemIndex, property);
		const type = mediaTypeFor(binary.mimeType, bytes);
		if (!type) {
			throw new NodeOperationError(
				this.getNode(),
				`The file in "${property}" is not an image or video Postrippl can post (JPEG, PNG, GIF, WebP, MP4, MOV or WebM)`,
				{ itemIndex },
			);
		}
		files.push({ name: uploadFileName(binary.fileName, type, index), type, bytes });
	}

	const response = (await postripplApiRequest.call(
		this,
		'POST',
		requestPath`/media/uploads`,
		{ files: files.map((file) => ({ name: file.name, type: file.type, size: file.bytes.length })) },
		{},
		itemIndex,
	)) as { uploads?: UploadSlot[] };

	const uploads = response.uploads ?? [];
	if (uploads.length !== files.length) {
		throw new NodeOperationError(
			this.getNode(),
			'Postrippl did not return an upload link for every file',
			{ itemIndex },
		);
	}

	const mediaUrls: string[] = [];
	for (const [index, file] of files.entries()) {
		try {
			await this.helpers.httpRequest({
				method: 'PUT',
				url: uploads[index].uploadUrl,
				headers: { 'Content-Type': file.type },
				body: file.bytes,
				json: false,
			});
		} catch (error) {
			throw new NodeOperationError(
				this.getNode(),
				`Uploading "${file.name}" to Postrippl failed: ${(error as Error).message}`,
				{ itemIndex },
			);
		}
		mediaUrls.push(uploads[index].mediaUrl);
	}
	return mediaUrls;
}
