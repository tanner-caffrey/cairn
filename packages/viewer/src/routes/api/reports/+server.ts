import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createReport } from '$lib/server/blocklist';
import { getSession } from '$lib/server/session';

export const POST: RequestHandler = async (event) => {
	const { request, locals } = event;
	const session = locals.session ?? (await getSession(event));

	try {
		const body = (await request.json()) as {
			targetType?: unknown;
			target?: unknown;
			reason?: unknown;
			details?: unknown;
		};

		const targetType = body.targetType;
		const target = typeof body.target === 'string' ? body.target.trim() : '';
		const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
		const details =
			typeof body.details === 'string' && body.details.trim()
				? body.details.trim().slice(0, 2000)
				: undefined;

		if (targetType !== 'cairn' && targetType !== 'creator') {
			return json(
				{ error: "targetType must be 'cairn' or 'creator'" },
				{ status: 400 }
			);
		}

		if (!target || target.length > 512) {
			return json({ error: 'A valid target is required' }, { status: 400 });
		}

		if (!reason || reason.length > 300) {
			return json({ error: 'Reason is required (max 300 characters)' }, { status: 400 });
		}

		const report = await createReport(
			{
				targetType,
				target,
				reason,
				details,
				reporterDid: session?.did
			},
			locals.db
		);

		return json({ success: true, report }, { status: 201 });
	} catch (error) {
		console.error('Create report error:', error);
		return json({ error: 'Failed to submit report' }, { status: 500 });
	}
};
