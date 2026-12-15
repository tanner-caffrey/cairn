import { describe, it, expect, beforeEach } from 'vitest';
import { MockCairnAgent, resetMockCairnAgent } from './mock-agent';
import { isMockMode, MOCK_CAIRNS, MOCK_USER } from './mock-data';
import {
	isSpacesEnabled,
	signSessionToken,
	verifySessionPayload,
	verifySessionToken
} from './session';
import { getBaseUrl, getOAuthClientMetadata, isLoopbackBaseUrl } from './oauth';
import { CAIRN_FULL_OAUTH_SCOPE, CAIRN_OAUTH_SCOPE } from '@cairn-garden/oauth/node';

describe('MockCairnAgent (Core + Spaces)', () => {
	let agent: MockCairnAgent;

	beforeEach(() => {
		resetMockCairnAgent();
		agent = new MockCairnAgent();
	});

	it('supports Personal Journal Space private visits and private charms', async () => {
		const visit = await agent.recordPrivateVisit(MOCK_CAIRNS[0].uri, {
			reflection: 'A peaceful pause.'
		});
		expect(visit.value.reflection).toBe('A peaceful pause.');

		const visits = await agent.listPrivateVisits();
		expect(visits.some((v) => v.uri === visit.uri)).toBe(true);

		await agent.acceptPrivateCharm(MOCK_CAIRNS[0].uri, visit.uri, {
			text: 'Quiet strength',
			symbol: '🌲'
		});
		const charm = await agent.getPrivateCharm();
		expect(charm?.value.content?.text).toBe('Quiet strength');

		await agent.setDownPrivateCharm();
		expect(await agent.getPrivateCharm()).toBeNull();
		expect((await agent.getPrivateCharmHistory()).length).toBe(1);
	});

	it('supports Private Creator Moderation Lists', async () => {
		const tokenUri = 'at://did:plc:visitor/garden.cairn.token/tok123';
		const decision = await agent.setPrivateTokenDisplay(
			MOCK_CAIRNS[0].uri,
			tokenUri,
			'hidden'
		);
		expect(decision.value.status).toBe('hidden');

		const list = await agent.listPrivateTokenDisplays(MOCK_CAIRNS[0].uri);
		expect(list).toHaveLength(1);
		expect(list[0].value.token).toBe(tokenUri);
	});

	it('supports Raiser-Only Private Tokens Spaces', async () => {
		const spaceUri = await agent.createPrivateTokenSpace(MOCK_CAIRNS[0].uri);
		expect(spaceUri.startsWith(`at:space/${MOCK_USER.did}/garden.cairn.privateTokens/`)).toBe(
			true
		);

		const created = await agent.leavePrivateToken(spaceUri, MOCK_CAIRNS[0].uri, {
			$type: 'text',
			text: 'Just for the keeper'
		});
		expect(created.spaceUri).toBe(spaceUri);

		const tokens = await agent.listPrivateTokens(spaceUri);
		expect(tokens).toHaveLength(1);
		expect(tokens[0].value.content?.text).toBe('Just for the keeper');
	});

	it('supports Invite-Only Circle Cairns and member management', async () => {
		const result = await agent.createCircleCairn(
			{
				name: 'winter-circle',
				title: 'Winter Circle',
				visibility: 'private'
			},
			['did:plc:friend-1']
		);

		expect(result.spaceUri.startsWith(`at:space/${MOCK_USER.did}/garden.cairn.space/`)).toBe(
			true
		);
		expect(result.members).toHaveLength(1);
		expect((await agent.getCircleCairn(result.spaceUri))?.value.title).toBe('Winter Circle');

		await agent.addCircleMember(result.spaceUri, 'did:plc:friend-2', {
			read: true,
			write: false
		});
		expect((await agent.listCircleMembers(result.spaceUri)).length).toBe(2);

		await agent.removeCircleMember(result.spaceUri, 'did:plc:friend-1');
		const remaining = await agent.listCircleMembers(result.spaceUri);
		expect(remaining).toHaveLength(1);
		expect(remaining[0].did).toBe('did:plc:friend-2');

		// Updating, moderating, provisioning private tokens, and deleting Circle cairns
		const updated = await agent.updateCairn(result.cairn.uri, {
			title: 'Winter Circle Updated'
		});
		expect(updated.value.title).toBe('Winter Circle Updated');
		expect((await agent.getCircleCairn(result.spaceUri))?.value.title).toBe(
			'Winter Circle Updated'
		);

		const tokUri = 'at://did:plc:friend-2/garden.cairn.token/tok-circle-1';
		expect((await agent.setTokenDisplay(result.cairn.uri, tokUri, 'shown')).value.status).toBe(
			'shown'
		);
		expect(
			(await agent.setPrivateTokenDisplay(result.cairn.uri, tokUri, 'hidden')).value.status
		).toBe('hidden');
		expect(
			(await agent.createPrivateTokenSpace(result.cairn.uri)).startsWith('at:space/')
		).toBe(true);

		const exportedBeforeDelete = await agent.exportUserData();
		expect(exportedBeforeDelete.cairns.some((c) => c.uri === result.cairn.uri)).toBe(true);

		await agent.deleteCairn(result.cairn.uri);
		expect(await agent.getCircleCairn(result.spaceUri)).toBeNull();
		expect(await agent.listCircleMembers(result.spaceUri)).toHaveLength(0);
	});

	it('exports full portable user data including Spaces data', async () => {
		const exported = await agent.exportUserData();
		expect(exported.did).toBe(MOCK_USER.did);
		expect(exported.cairns.length).toBeGreaterThan(0);
		expect(exported.spacesSupported).toBe(true);
		expect(exported.privateData?.journalSpaceUri).toContain('garden.cairn.journal/self');
	});
});

describe('mock-mode, session HMAC, and dynamic OAuth metadata', () => {
	it('respects explicit MOCK_MODE=false even in development', () => {
		expect(isMockMode({ MOCK_MODE: 'false', NODE_ENV: 'development' })).toBe(false);
		expect(isMockMode({ MOCK_MODE: 'true', NODE_ENV: 'production' })).toBe(true);
		expect(isMockMode({ NODE_ENV: 'development' })).toBe(true);
		expect(isMockMode({ NODE_ENV: 'production' })).toBe(false);
	});

	it('signs and verifies Web Crypto HMAC session tokens (with embedded handle) and Spaces gating', async () => {
		const env = { SESSION_SECRET: 'super-secret-test-key' };
		const token = await signSessionToken('did:plc:alice123', env, 3600, 'alice.bsky.social');
		expect(await verifySessionToken(token, env)).toBe('did:plc:alice123');
		expect(await verifySessionPayload(token, env)).toEqual({
			did: 'did:plc:alice123',
			handle: 'alice.bsky.social'
		});
		expect(await verifySessionToken(token + 'tampered', env)).toBeNull();
		expect(await verifySessionToken(token, { SESSION_SECRET: 'wrong-key' })).toBeNull();

		expect(isSpacesEnabled({ NODE_ENV: 'production' })).toBe(false);
		expect(isSpacesEnabled({ NODE_ENV: 'production', ENABLE_SPACES_SCOPE: 'true' })).toBe(true);
		expect(isSpacesEnabled({ MOCK_MODE: 'true' })).toBe(true);
	});

	it('builds dynamic OAuth metadata for custom domains, workers.dev, and loopback', () => {
		expect(getBaseUrl('https://cairn.tannercaf.workers.dev')).toBe(
			'https://cairn.tannercaf.workers.dev'
		);
		expect(isLoopbackBaseUrl('http://localhost:5173')).toBe(true);

		const prodMeta = getOAuthClientMetadata('https://cairn.garden', {});
		expect(prodMeta.client_id).toBe('https://cairn.garden/oauth-client-metadata.json');
		expect(prodMeta.scope).toBe(CAIRN_OAUTH_SCOPE);
		expect(prodMeta.token_endpoint_auth_method).toBe('none');

		const spacesMeta = getOAuthClientMetadata('https://cairn.garden', {
			ENABLE_SPACES_SCOPE: 'true'
		});
		expect(spacesMeta.scope).toBe(CAIRN_FULL_OAUTH_SCOPE);

		const loopbackMeta = getOAuthClientMetadata('http://localhost:5173', {});
		expect(loopbackMeta.application_type).toBe('native');
		expect(loopbackMeta.redirect_uris).toEqual(['http://127.0.0.1:5173/api/auth/callback']);
		expect(loopbackMeta.client_id.startsWith('http://localhost?redirect_uri=')).toBe(true);
	});
});
