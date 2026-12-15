import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAuthenticatedAgent } from '$lib/server/session';
import { getBlobRefProxyUrl } from '$lib/blob';

const MAX_SIZE = 1 * 1024 * 1024; // 1MB
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export const POST: RequestHandler = async (event) => {
	const auth = await getAuthenticatedAgent(event);
	if (!auth) {
		return json({ error: 'Not authenticated' }, { status: 401 });
	}

	try {
		const formData = await event.request.formData();
		const file = formData.get('file');

		if (!(file instanceof File)) {
			return json({ error: 'No image file provided' }, { status: 400 });
		}

		if (!ALLOWED_TYPES.includes(file.type)) {
			return json(
				{
					error: `Invalid image type: ${file.type || 'unknown'}. Allowed: ${ALLOWED_TYPES.join(', ')}`
				},
				{ status: 400 }
			);
		}

		if (file.size <= 0) {
			return json({ error: 'Image file is empty' }, { status: 400 });
		}

		if (file.size > MAX_SIZE) {
			return json(
				{ error: `Image exceeds ${MAX_SIZE / 1024 / 1024}MB limit` },
				{ status: 400 }
			);
		}

		const data = new Uint8Array(await file.arrayBuffer());
		const blob = await auth.cairnAgent.uploadImage(data, file.type);
		const url = getBlobRefProxyUrl(auth.did, blob);

		return json({
			success: true,
			blob,
			url
		});
	} catch (error) {
		console.error('Upload error:', error);
		return json({ error: 'Failed to upload image' }, { status: 500 });
	}
};
