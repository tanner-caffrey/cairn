import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	addBlockedItem,
	listBlockedItems,
	listReports,
	removeBlockedItem,
	resolveReport
} from '$lib/server/blocklist';
import { isAdminDid } from '$lib/server/allowlist';
import { getSession, type SessionInfo } from '$lib/server/session';
import { removeIndexedCairn } from '$lib/server/discovery';

type AdminCheck =
	| { ok: true; session: SessionInfo }
	| { ok: false; response: Response };

async function requireAdmin(event: Parameters<RequestHandler>[0]): Promise<AdminCheck> {
	const session = event.locals.session ?? (await getSession(event));
	if (!session) {
		return { ok: false, response: json({ error: 'Not authenticated' }, { status: 401 }) };
	}
	if (!isAdminDid(session.did, event.locals.runtimeEnv)) {
		return { ok: false, response: json({ error: 'Admin access required' }, { status: 403 }) };
	}
	return { ok: true, session };
}

export const GET: RequestHandler = async (event) => {
	const auth = await requireAdmin(event);
	if (!auth.ok) return auth.response;

	try {
		const [blocked, reports] = await Promise.all([
			listBlockedItems(event.locals.db),
			listReports(undefined, event.locals.db)
		]);
		return json({ blocked, reports });
	} catch (error) {
		console.error('Admin blocklist GET error:', error);
		return json({ error: 'Failed to load moderation data' }, { status: 500 });
	}
};

export const POST: RequestHandler = async (event) => {
	const auth = await requireAdmin(event);
	if (!auth.ok) return auth.response;

	try {
		const body = (await event.request.json()) as {
			type?: unknown;
			target?: unknown;
			reason?: unknown;
			reportId?: unknown;
		};

		const type = body.type;
		const target = typeof body.target === 'string' ? body.target.trim() : '';
		const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
		const reportId = typeof body.reportId === 'string' ? body.reportId.trim() : '';

		if (type !== 'cairn' && type !== 'creator') {
			return json({ error: "type must be 'cairn' or 'creator'" }, { status: 400 });
		}

		if (!target || !reason) {
			return json({ error: 'target and reason are required' }, { status: 400 });
		}

		const item = await addBlockedItem(
			{
				type,
				target,
				reason,
				blockedBy: auth.session.did
			},
			event.locals.db
		);

		if (type === 'cairn') {
			await removeIndexedCairn(target, event.locals.db).catch(() => {});
		}

		if (reportId) {
			await resolveReport(reportId, auth.session.did, 'resolved', event.locals.db).catch(
				() => {}
			);
		}

		return json({ success: true, item }, { status: 201 });
	} catch (error) {
		console.error('Admin blocklist POST error:', error);
		return json({ error: 'Failed to add blocklist entry' }, { status: 500 });
	}
};

export const DELETE: RequestHandler = async (event) => {
	const auth = await requireAdmin(event);
	if (!auth.ok) return auth.response;

	try {
		const body = (await event.request.json()) as { id?: unknown };
		const id = typeof body.id === 'string' ? body.id.trim() : '';

		if (!id) {
			return json({ error: 'Blocklist entry id is required' }, { status: 400 });
		}

		const removed = await removeBlockedItem(id, event.locals.db);
		if (!removed) {
			return json({ error: 'Blocklist entry not found' }, { status: 404 });
		}

		return json({ success: true });
	} catch (error) {
		console.error('Admin blocklist DELETE error:', error);
		return json({ error: 'Failed to remove blocklist entry' }, { status: 500 });
	}
};

export const PATCH: RequestHandler = async (event) => {
	const auth = await requireAdmin(event);
	if (!auth.ok) return auth.response;

	try {
		const body = (await event.request.json()) as {
			reportId?: unknown;
			status?: unknown;
		};

		const reportId = typeof body.reportId === 'string' ? body.reportId.trim() : '';
		const status = body.status;

		if (!reportId || (status !== 'resolved' && status !== 'dismissed')) {
			return json(
				{ error: "reportId and status ('resolved' | 'dismissed') are required" },
				{ status: 400 }
			);
		}

		const updated = await resolveReport(
			reportId,
			auth.session.did,
			status,
			event.locals.db
		);
		if (!updated) {
			return json({ error: 'Report not found' }, { status: 404 });
		}

		return json({ success: true, report: updated });
	} catch (error) {
		console.error('Admin blocklist PATCH error:', error);
		return json({ error: 'Failed to update report status' }, { status: 500 });
	}
};
