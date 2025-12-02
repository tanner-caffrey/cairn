import { BrowserOAuthClient } from '@atproto/oauth-client-browser'
import type {
  CairnOAuthClientConfig,
  CairnOAuthSession,
  SignInOptions,
} from './types.js'

export type { CairnOAuthClientConfig, CairnOAuthSession, SignInOptions }

export interface CairnBrowserOAuthClientOptions extends CairnOAuthClientConfig {
  /** Popup mode instead of redirect */
  usePopup?: boolean
}

export class CairnBrowserOAuthClient {
  private client: BrowserOAuthClient | null = null
  private currentSession: CairnOAuthSession | undefined
  private listeners: Set<(session: CairnOAuthSession | undefined) => void> = new Set()
  private config: CairnBrowserOAuthClientOptions

  constructor(config: CairnBrowserOAuthClientOptions) {
    this.config = config
  }

  private async getClient(): Promise<BrowserOAuthClient> {
    if (!this.client) {
      this.client = await BrowserOAuthClient.load({
        clientId: this.config.clientId,
      })
    }
    return this.client
  }

  private notifyListeners(): void {
    for (const listener of this.listeners) {
      listener(this.currentSession)
    }
  }

  private sessionToCarinSession(session: { did: string; handle: string } & Record<string, unknown>): CairnOAuthSession {
    return {
      did: session.did,
      handle: session.handle,
      session: session as unknown as CairnOAuthSession['session'],
    }
  }

  async init(): Promise<CairnOAuthSession | undefined> {
    const client = await this.getClient()
    const result = await client.init()

    if (result?.session) {
      this.currentSession = this.sessionToCarinSession(result.session as never)
      this.notifyListeners()
      return this.currentSession
    }

    return undefined
  }

  async signIn(handle: string, options?: SignInOptions): Promise<void> {
    const client = await this.getClient()

    if (this.config.usePopup) {
      const session = await client.signInPopup(handle, {
        signal: options?.signal,
      })
      this.currentSession = this.sessionToCarinSession(session as never)
      this.notifyListeners()
    } else {
      await client.signInRedirect(handle, {
        state: options?.state,
        signal: options?.signal,
      })
    }
  }

  async signOut(): Promise<void> {
    if (this.currentSession) {
      const client = await this.getClient()
      await client.revoke(this.currentSession.did)
      this.currentSession = undefined
      this.notifyListeners()
    }
  }

  getSession(): CairnOAuthSession | undefined {
    return this.currentSession
  }

  onSessionChange(
    callback: (session: CairnOAuthSession | undefined) => void
  ): () => void {
    this.listeners.add(callback)
    return () => {
      this.listeners.delete(callback)
    }
  }

  dispose(): void {
    this.client?.dispose()
    this.client = null
    this.listeners.clear()
  }
}

export function createBrowserOAuthClient(
  config: CairnBrowserOAuthClientOptions
): CairnBrowserOAuthClient {
  return new CairnBrowserOAuthClient(config)
}
