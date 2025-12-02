# Cairn - Design Planning Roadmap

This document outlines all the design decisions that need to be made before implementation begins. Each section contains key questions that must be answered to ensure a complete and coherent design.

## Status: Complete ✓

- [x] 1. Define Suggested Cairn Types
- [x] 2. Design Content Schemas for Each Type
- [x] 3. Finalize Blessing/Charm Mechanism
- [x] 4. Design Visitor Tracking Configurations
- [x] 5. Define OAuth Scopes and Permissions
- [x] 6. Design Consent Disclosure UX
- [x] 7. Plan Error Handling and Edge Cases
- [x] 8. Design Viewer Service URL Routing
- [x] 9. Finalize Lexicon Schemas
- [x] 10. Design Client Library API
- [x] 11. Plan Viewer Service Architecture
- [x] 12. Design Custom Cairn Integration

---

## 1. Define Suggested Cairn Types (Reference Implementations) ✓

**Purpose:** Provide well-documented patterns for common cairn types. These are suggestions, not enforced types - creators can use any type string they want.

**Philosophy:** Types are reference implementations, not restrictions. The `type` field is a freeform string. We provide examples and templates, but custom types are encouraged.

**Decisions:**
- [x] List of suggested types
- [x] Purpose statement for each
- [x] Default privacy level for each
- [x] User interaction model for each

### Suggested Types:

#### 1. Prayer / Devotion
- **Type string:** `prayer`
- **Purpose:** Personal spiritual practice, meditation, intention-setting
- **Interaction:** Click to pray / light a candle / bow
- **Default privacy:** Private (no visitor tracking)
- **Content:** Minimal - maybe private intention text
- **Blessing:** "You carry the peace of this shrine"

#### 2. Memorial / Remembrance
- **Type string:** `memorial`
- **Purpose:** Honor someone/something, share memory with others
- **Interaction:** Leave a message, read others' messages
- **Default privacy:** Public (visitor tracking with content)
- **Content:** Message text, optional name
- **Blessing:** "You carry the memory of [name]"

#### 3. Offering / Gratitude
- **Type string:** `offering`
- **Purpose:** Leave something behind, express thanks
- **Interaction:** Add to a pile, contribute to a collection
- **Default privacy:** Anonymous (count only, no identity)
- **Content:** What was offered (stone, flower, coin - symbolic)
- **Blessing:** "You carry the gratitude of this place"

#### 4. Witness / Counter
- **Type string:** `witness`
- **Purpose:** Simply mark "I was here"
- **Interaction:** Single click/tap
- **Default privacy:** Anonymous counter
- **Content:** None (just the visit itself)
- **Blessing:** "You have witnessed"

---

## 2. Design Content Schemas for Each Suggested Cairn Type ✓

**Purpose:** Define the exact data structure of interaction content for each cairn type.

**Decisions:**
- [x] JSON schema for each suggested type's content
- [x] Validation rules (maxLength, required fields, etc.)
- [x] Versioning strategy
- [x] Example content for each type

### Base Content Fields (All Types)

All content objects include these standard fields:
```json
{
  "$type": "prayer",     // Required: identifies content type for validation
  "$version": "1"        // Required: enables schema evolution
}
```

### Protocol-Level Limits
- **Text fields**: Max 2000 characters at protocol level
- **Cairn-specific limits**: Cairn config can set lower limits (e.g., 500 char messages)
- **Total content size**: Max 10KB JSON

### Content Schemas by Type

#### Prayer (`prayer`)
```json
{
  "$type": "prayer",
  "$version": "1",
  "intention": "healing",        // optional, private
  "text": "...",                  // optional, private prayer text (max 2000)
  "duration": 30                  // optional, seconds spent
}
```
Minimal valid content:
```json
{ "$type": "prayer", "$version": "1" }
```

#### Memorial (`memorial`)
```json
{
  "$type": "memorial",
  "$version": "1",
  "message": "Rest in peace...",  // required, max 2000 (cairn can limit lower)
  "name": "Anonymous"             // optional, who's leaving the message
}
```

#### Offering (`offering`)
```json
{
  "$type": "offering",
  "$version": "1",
  "item": { ... },                // freeform JSON - creator defines structure
  "note": "With gratitude"        // optional personal note (max 2000)
}
```
Item examples (all valid, creator's choice):
```json
{ "item": "stone" }
{ "item": { "type": "flower", "color": "white" } }
{ "item": { "name": "candle", "lit": true } }
```

#### Witness (`witness`)
```json
{
  "$type": "witness",
  "$version": "1"
}
```
The act of witnessing IS the content. No additional fields needed.

---

## 3. Finalize Blessing/Charm Mechanism Behavior ✓

**Purpose:** Fully specify how the blessing/charm system works.

**Decisions:**
- [x] Blessing data structure
- [x] Relationship between interaction and blessing
- [x] User control over blessings
- [x] Blessing visibility options
- [x] History management

### What Is a Blessing?

A blessing is "a record of the last cairn you interacted with - like a charm you carry around, or a blessing bestowed upon you."

It contains:
- Reference to the cairn
- When you received it
- Creator-defined blessing content (text, symbol, etc.)
- Optional: reference to your interaction

### Blessing Behavior

#### Granting Blessings
- **Not automatic**: Only interactions the cairn specifies as blessing-granting
- Cairn definition includes `grantsBlessings: boolean` (or similar config)
- Some cairns may have interactions that don't grant blessings

#### User Control
- **Opt-out available**: Users can choose not to receive a blessing
- Keep the interaction record, skip the blessing update
- Consent flow should make this clear

#### Visibility
- **Default private**: Blessings are in user's repo but not displayed publicly
- **Opt-in public**: User can choose to make current blessing visible
- Even though data is technically public on ATProto, clients/renderers should respect user's visibility settings
- Possible setting: `blessingVisibility: "private" | "public"`

#### Repeat Visits
- **Replaces**: Visiting the same cairn again replaces the old blessing
- Old blessing goes to history
- New blessing becomes current
- Technically a "new" blessing each time

#### Restoring Old Blessings
- **Not supported**: Cannot restore old blessing from history
- Must visit the cairn again to receive that blessing
- History is for viewing/remembering, not restoring

### Blessing Data in Cairn Definition

```json
// In com.cairn.definition
{
  "blessing": {
    "enabled": true,
    "text": "You carry the peace of this shrine",
    "symbol": "🕯️"
  }
}
```

### Blessing Record Structure

```json
// In com.cairn.blessing (user's repo)
{
  "cairn": "at://creator.did/com.cairn.definition/tid",
  "interaction": "at://user.did/com.cairn.interaction/tid",  // optional ref
  "receivedAt": "2025-01-15T...",
  "content": {
    "text": "You carry the peace of this shrine",
    "symbol": "🕯️"
  },
  "visibility": "private"  // user's choice
}
```

### User Settings (Future Consideration)

Users may want global blessing preferences:
- Always accept blessings
- Always decline blessings
- Ask each time (default)
- Public/private default

---

## 4. Design Visitor Tracking Configurations Per Cairn Type ✓

**Purpose:** Define exactly what can be tracked and how creators configure it.

**Decisions:**
- [x] Complete list of recordFields
- [x] Default tracking per cairn type
- [x] Preset configurations
- [x] Mutability rules
- [x] Migration strategy for config changes

### Trackable Fields

| Field | Description |
|-------|-------------|
| `timestamp` | When the interaction occurred |
| `identity` | Visitor's DID/handle |
| `preview` | Excerpt of content (e.g., first 100-200 chars) |
| `content` | Full interaction content |

### Default Tracking Per Suggested Type

| Type | Default Tracking | Default Fields |
|------|------------------|----------------|
| `prayer` | Disabled | - |
| `memorial` | Enabled | timestamp, identity, content |
| `offering` | Enabled | timestamp only (anonymous) |
| `witness` | Enabled | timestamp only (anonymous) |

### Preset Configurations

Named presets for convenience (creators can also customize):

```
"none"        → tracking disabled
"anonymous"   → timestamp only (no identity)
"guestbook"   → timestamp + identity + preview
"full"        → timestamp + identity + full content
```

### Custom Configuration

Creators can customize beyond presets:
```json
{
  "visitorTracking": {
    "enabled": true,
    "fields": ["timestamp", "identity", "preview"],
    "previewLength": 150,
    "visibility": "public"
  }
}
```

### Configuration Mutability

- **Can change after creation**: Yes
- **Affects existing records**: No
- **Behavior**: New interactions use new config, existing records unchanged
- **No backfill**: Cannot retroactively add/remove fields from existing visitor records
- **Version tracking**: Consider storing config version with each visitor record for clarity

### Visitor Count

- Cairns can choose to display visitor count
- Possible even with anonymous tracking (count timestamps)
- Up to cairn/creator whether to show this
- Could be in cairn definition: `showVisitorCount: true`

---

## 5. Define OAuth Scopes and Permission Requirements ✓

**Purpose:** Specify the exact ATProto OAuth implementation and permission model.

**Decisions:**
- [x] OAuth scope definitions
- [x] Token lifetime and refresh strategy
- [x] Credential storage architecture
- [x] Revocation handling
- [x] Self-hosted auth model

### ATProto OAuth Overview

ATProto uses OAuth 2.1 with:
- **No pre-registration**: Client ID = URL to metadata JSON
- **DIDs as primary keys**: Handles are mutable, always store DIDs
- **Automatic token refresh**: System handles credential renewal
- **Client types**: Public (frontend-only) vs Confidential (has backend)

### Viewer Service: Confidential Client

The viewer service is a **confidential client** (has backend):
- Uses JWKS for client authentication
- Enables longer-lived sessions
- Backend mediates all OAuth (BFF pattern)

### Scopes

**Initial approach:**
- Use `atproto` or `transition:generic` scope (broad access)
- Move to granular collection-specific scopes when ATProto supports them

**Future goal:**
- Scope to `com.cairn.*` collections only when available
- Minimal permissions principle

### Token Lifetime & Persistence

#### Visitor Tokens
- **Persistent sessions by default** ("remember me")
- Automatic refresh while session is active
- Users can explicitly log out
- Token stored in secure httpOnly cookie
- Refresh token managed by backend

#### Creator Tokens
- **Long-lived persistent sessions**
- Required for visitor tracking to work across visitor sessions
- Stored securely in database (encrypted)
- Automatic refresh
- Creator can revoke via PDS settings or viewer service UI

### Credential Storage

**Visitor tokens:**
- Session cookie (httpOnly, secure)
- Refresh token in backend database

**Creator tokens:**
- Encrypted in database (SQLite/PostgreSQL)
- Associated with creator DID
- Refresh token for automatic renewal

### Revocation Handling

**If creator revokes viewer service access:**
- Cairn becomes read-only for new visitors
- Existing visitor records unchanged
- Visitors can still view cairn but not interact (if tracking was enabled)
- If no visitor tracking, visitors can still interact (writes only to their repo)

**If visitor revokes mid-session:**
- Current interaction fails gracefully
- Clear error message
- Prompt to re-authenticate if desired

### Self-Hosted Cairns

**Two options:**

1. **App Passwords** (simpler)
   - Creator generates app password from PDS settings
   - Configures cairn with password
   - Full access, simpler setup

2. **OAuth** (more secure)
   - Self-hosted cairn runs own OAuth flow
   - Same confidential client pattern
   - More complex but follows best practices

**Recommendation:** Support both, document app passwords for quick setup, OAuth for production.

---

## 6. Design Consent Disclosure UX Flows ✓

**Purpose:** Create clear, user-friendly consent interfaces.

**Decisions:**
- [x] Consent UI wireframes/mockups
- [x] Copy/messaging for each privacy level
- [x] Preview mechanism
- [x] Consent persistence strategy
- [x] Onboarding flow for new users
- [x] Responsive design approach

### Interaction Flow

#### Step 1: Visitor Arrives
- Sees cairn (image, title, description)
- Can view but hasn't interacted yet
- If public visitor tracking, can see previous visitors/messages

#### Step 2: Clicks "Interact"
Consent disclosure appears:

```
┌─────────────────────────────────────────┐
│  Interacting with this cairn will:      │
│                                         │
│  ✓ Record your prayer in YOUR repo      │
│    (private to you)                     │
│                                         │
│  ✓ Share your visit with the creator    │
│    (timestamp, anonymous)               │
│                                         │
│  [ ] Don't show this again for this     │
│      cairn                              │
│                                         │
│  [Cancel]  [Continue]                   │
└─────────────────────────────────────────┘
```

#### Step 3: Blessing Step (Separate)
If cairn grants blessings:

```
┌─────────────────────────────────────────┐
│  This cairn offers a blessing:          │
│                                         │
│  "You carry the peace of this shrine"   │
│  🕯️                                     │
│                                         │
│  ( ) Accept blessing                    │
│  ( ) Decline blessing                   │
│                                         │
│  [Back]  [Complete Interaction]         │
└─────────────────────────────────────────┘
```

#### Step 4: OAuth (If Not Logged In)
- Redirect to PDS for authentication
- Return to complete interaction

#### Step 5: Confirmation
- Show success message
- Display blessing received (if accepted)

### Disclosure Summaries

Summarized format for visitor tracking:

| Tracking Config | Summary Text |
|-----------------|--------------|
| None | "Private to you only" |
| Anonymous | "timestamp, anonymous" |
| Guestbook | "timestamp, your handle, preview" |
| Full | "timestamp, your handle, full content" |

### Consent Persistence

- **"Don't show again" checkbox**: Stores preference per cairn
- **Re-prompt on permission change**: If cairn updates tracking config, show disclosure again
- **Store consent version**: Track which config version user consented to
- **Clear on logout**: Reset preferences when user logs out

### First-Time Users (No ATProto Account)

Dedicated info page explaining:
- What ATProto is (briefly, non-technical)
- Why cairns use it (data ownership, portability)
- Easiest way to get started: sign up via Bluesky
- Link to Bluesky signup
- "Already have an account? Log in"

```
┌─────────────────────────────────────────┐
│  To interact with cairns, you need an   │
│  ATProto account.                       │
│                                         │
│  ATProto lets you own your data and     │
│  carry it with you across apps.         │
│                                         │
│  The easiest way to get started:        │
│  → Sign up at Bluesky (bsky.app)        │
│                                         │
│  [Sign up with Bluesky]                 │
│  [Learn more about ATProto]             │
│                                         │
│  Already have an account? [Log in]      │
└─────────────────────────────────────────┘
```

### Progressive Web App (PWA)

**Same app for desktop and mobile:**
- Responsive design, single codebase
- PWA enables "install to home screen"
- Works offline for viewing (interactions need network)
- Native-like experience on mobile
- Push notifications (future: blessing received, etc.)

**PWA Requirements:**
- Service worker for offline caching
- Web app manifest
- HTTPS required
- Responsive CSS

---

## 7. Plan Error Handling and Edge Cases ✓

**Purpose:** Identify failure modes and design resilient behavior.

**Decisions:**
- [x] Error taxonomy and handling strategies
- [x] Retry policies
- [x] Rollback mechanisms
- [x] User-facing error messages
- [x] Logging and monitoring approach
- [x] Graceful degradation strategies

### Error Categories

#### 1. Network/PDS Errors
- Visitor's PDS unreachable
- Creator's PDS unreachable
- Timeout during write

#### 2. Auth Errors
- Token expired mid-interaction
- Creator revoked access
- Visitor revoked access

#### 3. Write Failures
- Interaction write failed
- Visitor tracking write failed
- Blessing update failed

#### 4. Data Errors
- Cairn definition malformed/missing
- Content validation fails
- Repo quota exceeded

### Error Handling Table

| Error | User Message | Behavior |
|-------|--------------|----------|
| Visitor PDS down | "Can't reach your account. Try again later." | Retry button, no partial write |
| Creator PDS down | "Can't complete interaction. Try again later." | Rollback, no partial state |
| Token expired | "Session expired. Please log in again." | Re-auth flow |
| Validation fail | "Your message is too long" (specific) | Let user fix and retry |
| Quota exceeded | "Your repo is full" | Link to PDS management |
| Cairn not found | "This cairn doesn't exist or was removed" | 404 page |
| Malformed cairn | "This cairn has a configuration error" | Contact creator info |

### Partial Failure Strategy

**Policy: Rollback on partial failure**

If any part of the interaction fails, roll back the entire operation:
- Don't leave interaction without tracking (if tracking enabled)
- Don't leave interaction without blessing (if blessing enabled)
- All-or-nothing transaction

**Rollback order:**
1. Attempt all writes
2. If any fail, delete any successful writes
3. Show error, let user retry

### Retry Strategy

**Automatic retries for transient errors:**
- Max attempts: 3-5
- Backoff: Exponential (1s, 2s, 4s...)
- Retry on: Network timeout, 5xx errors, rate limits
- Don't retry on: Auth errors, validation errors, 4xx errors

### Offline Support

**Not supported for interactions** - requires network to write to repos.

**Offline viewing only:**
- Cache cairn definitions in service worker
- Show cached cairn info when offline
- Disable interaction buttons with message: "You're offline"
- Sync when back online (viewing only, no queued actions)

### Logging (Privacy-Conscious)

**What we log:**
- Error types and codes (no content)
- Timestamps
- Cairn IDs (public anyway)
- Request timing/performance metrics
- Aggregated stats (counts, error rates)

**What we DON'T log:**
- Visitor DIDs/handles (unless explicit consent)
- Interaction content
- Blessing choices
- IP addresses (or hash if needed for abuse prevention)

**Log levels:**
| Level | Use | Production |
|-------|-----|------------|
| `error` | Failed operations (no PII) | ✓ |
| `warn` | Retries, edge cases | ✓ |
| `info` | Aggregate metrics | ✓ |
| `debug` | Detailed debugging | ✗ |

### Rate Limiting

- Per-visitor: X interactions per minute per cairn
- Per-cairn: X total interactions per minute
- Graceful message: "Please slow down. Try again in a moment."

---

## 8. Design Viewer Service URL Routing and Resolution ✓

**Purpose:** Define exact URL structure and lookup behavior.

**Domain:** `cairn.garden`

**Decisions:**
- [x] URL schema and routing rules
- [x] TID vs name resolution algorithm
- [x] HTTP status codes for various scenarios
- [x] Redirect policies
- [x] Error page designs
- [x] Metadata/sharing strategy

### URL Structure

```
cairn.garden/                              → Homepage
cairn.garden/@alice.bsky.social            → List of alice's cairns
cairn.garden/@alice.bsky.social/forest-shrine  → Cairn by name
cairn.garden/@alice.bsky.social/3jzfcijpj2z2a  → Cairn by TID
cairn.garden/did:plc:abc123/forest-shrine  → Cairn by DID + name
cairn.garden/c/abc123                      → Short URL redirect
cairn.garden/about                         → About page
cairn.garden/get-started                   → ATProto signup info
```

### Handle Format

Use `@` prefix for handles:
- `@alice.bsky.social` - clearly indicates a handle
- `did:plc:abc123` - DID format also supported (no @)

### Resolution Algorithm

```
1. Parse URL: /@handle/identifier OR /did:xxx/identifier
2. If handle → resolve to DID
3. Check identifier format:
   - TID pattern (13 chars, base32-sortable)?
     → Direct fetch: at://did/com.cairn.definition/tid
   - Otherwise treat as name
     → List cairns for DID, find where name === identifier
4. If found → render cairn
5. If not found → check redirect history → 404/tombstone
```

### Deleted Cairns

**Tombstone page** instead of plain 404:
- "This cairn was removed by its creator"
- Show when it existed (if known)
- Link back to creator's cairn list
- HTTP status: 410 Gone

### Name Changes / Redirects

**Optional redirect on deletion/rename:**
- Creator can choose to set up redirect when changing name
- Old URL → redirect to new URL (301)
- Stored in cairn definition or separate redirect record
- If no redirect configured → tombstone/404

### Short URLs

Format: `cairn.garden/c/<shortcode>`

- Generate short code when cairn created
- Store mapping: shortcode → full cairn URI
- Redirect to canonical URL
- Useful for QR codes, sharing

### OpenGraph / Social Sharing

Meta tags for preview cards:

```html
<meta property="og:title" content="Forest Shrine" />
<meta property="og:description" content="A prayer cairn by @alice.bsky.social" />
<meta property="og:image" content="[cairn imagery or default]" />
<meta property="og:url" content="https://cairn.garden/@alice/forest-shrine" />
<meta property="og:type" content="website" />
```

- Use cairn imagery if available
- Fallback to type-based default image
- Include cairn type in description

### QR Code Support

- Generate QR code for any cairn URL
- Available at: `cairn.garden/@handle/name/qr`
- Or via UI button "Get QR Code"
- Enables physical cairn markers pointing to digital cairns

### HTTP Status Codes

| Scenario | Status |
|----------|--------|
| Cairn found | 200 |
| Redirect (name change) | 301 |
| Short URL redirect | 302 |
| Cairn deleted (tombstone) | 410 |
| Cairn not found | 404 |
| Handle doesn't exist | 404 |

---

## 9. Finalize All Lexicon Schemas with Complete Validation Rules ✓

**Purpose:** Lock down the exact ATProto lexicon definitions before implementation.

**Namespace:** `garden.cairn.*` (matching domain cairn.garden)

**Decisions:**
- [x] Complete garden.cairn.definition schema
- [x] Complete garden.cairn.interaction schema
- [x] Complete garden.cairn.blessing schema
- [x] Complete garden.cairn.history schema
- [x] Complete garden.cairn.visitor schema
- [x] Blob handling rules
- [x] No custom XRPCs (use standard ATProto APIs)

### Blob Handling (Images)

- **Max size**: 2MB
- **Accepted formats**: JPEG, PNG, GIF, WebP
- **Storage**: ATProto blob storage in creator's repo

### garden.cairn.definition

```json
{
  "lexicon": 1,
  "id": "garden.cairn.definition",
  "defs": {
    "main": {
      "type": "record",
      "key": "tid",
      "record": {
        "type": "object",
        "required": ["name", "type", "title", "createdAt"],
        "properties": {
          "name": {
            "type": "string",
            "maxLength": 128,
            "description": "URL-safe identifier, unique per creator"
          },
          "shortCode": {
            "type": "string",
            "maxLength": 16,
            "description": "Short URL code for sharing"
          },
          "type": {
            "type": "string",
            "maxLength": 64,
            "description": "Cairn type (prayer, memorial, offering, witness, or custom)"
          },
          "title": {
            "type": "string",
            "maxLength": 300
          },
          "description": {
            "type": "string",
            "maxLength": 3000
          },
          "imagery": {
            "type": "blob",
            "accept": ["image/jpeg", "image/png", "image/gif", "image/webp"],
            "maxSize": 2097152
          },
          "imageAlt": {
            "type": "string",
            "maxLength": 500
          },
          "contentSchema": {
            "type": "unknown",
            "description": "Optional schema describing expected content structure"
          },
          "blessing": {
            "type": "ref",
            "ref": "#blessingConfig"
          },
          "visitorTracking": {
            "type": "ref",
            "ref": "#visitorTrackingConfig"
          },
          "showVisitorCount": {
            "type": "boolean",
            "default": false
          },
          "createdAt": {
            "type": "string",
            "format": "datetime"
          }
        }
      }
    },
    "blessingConfig": {
      "type": "object",
      "properties": {
        "enabled": {
          "type": "boolean",
          "default": true
        },
        "text": {
          "type": "string",
          "maxLength": 500
        },
        "symbol": {
          "type": "string",
          "maxLength": 10
        }
      }
    },
    "visitorTrackingConfig": {
      "type": "object",
      "properties": {
        "enabled": {
          "type": "boolean",
          "default": false
        },
        "preset": {
          "type": "string",
          "knownValues": ["none", "anonymous", "guestbook", "full"]
        },
        "fields": {
          "type": "array",
          "items": {
            "type": "string",
            "knownValues": ["timestamp", "identity", "preview", "content"]
          }
        },
        "previewLength": {
          "type": "integer",
          "default": 200,
          "maximum": 500
        },
        "visibility": {
          "type": "string",
          "knownValues": ["private", "creator-only", "public"],
          "default": "creator-only"
        }
      }
    }
  }
}
```

### garden.cairn.interaction

```json
{
  "lexicon": 1,
  "id": "garden.cairn.interaction",
  "defs": {
    "main": {
      "type": "record",
      "key": "tid",
      "record": {
        "type": "object",
        "required": ["cairn", "createdAt"],
        "properties": {
          "cairn": {
            "type": "string",
            "format": "at-uri",
            "description": "Reference to cairn: at://did/garden.cairn.definition/tid"
          },
          "content": {
            "type": "unknown",
            "maxSize": 10240,
            "description": "Interaction content with $type and $version fields"
          },
          "createdAt": {
            "type": "string",
            "format": "datetime"
          }
        }
      }
    }
  }
}
```

### garden.cairn.blessing

```json
{
  "lexicon": 1,
  "id": "garden.cairn.blessing",
  "defs": {
    "main": {
      "type": "record",
      "key": "literal:self",
      "record": {
        "type": "object",
        "required": ["cairn", "receivedAt"],
        "properties": {
          "cairn": {
            "type": "string",
            "format": "at-uri"
          },
          "interaction": {
            "type": "string",
            "format": "at-uri",
            "description": "Reference to the interaction that granted this blessing"
          },
          "content": {
            "type": "object",
            "properties": {
              "text": { "type": "string", "maxLength": 500 },
              "symbol": { "type": "string", "maxLength": 10 }
            }
          },
          "visibility": {
            "type": "string",
            "knownValues": ["private", "public"],
            "default": "private"
          },
          "receivedAt": {
            "type": "string",
            "format": "datetime"
          }
        }
      }
    }
  }
}
```

### garden.cairn.history

```json
{
  "lexicon": 1,
  "id": "garden.cairn.history",
  "defs": {
    "main": {
      "type": "record",
      "key": "tid",
      "record": {
        "type": "object",
        "required": ["cairn", "receivedAt"],
        "properties": {
          "cairn": {
            "type": "string",
            "format": "at-uri"
          },
          "interaction": {
            "type": "string",
            "format": "at-uri"
          },
          "content": {
            "type": "object",
            "properties": {
              "text": { "type": "string", "maxLength": 500 },
              "symbol": { "type": "string", "maxLength": 10 }
            }
          },
          "receivedAt": {
            "type": "string",
            "format": "datetime"
          }
        }
      }
    }
  }
}
```

### garden.cairn.visitor

```json
{
  "lexicon": 1,
  "id": "garden.cairn.visitor",
  "defs": {
    "main": {
      "type": "record",
      "key": "tid",
      "record": {
        "type": "object",
        "required": ["cairn", "interaction", "timestamp"],
        "properties": {
          "cairn": {
            "type": "string",
            "format": "at-uri",
            "description": "Reference to the cairn definition"
          },
          "interaction": {
            "type": "string",
            "format": "at-uri",
            "description": "Reference to visitor's interaction record"
          },
          "visitor": {
            "type": "string",
            "format": "did",
            "description": "Visitor DID (if identity tracking enabled)"
          },
          "preview": {
            "type": "string",
            "maxLength": 500,
            "description": "Content preview (if preview tracking enabled)"
          },
          "content": {
            "type": "unknown",
            "maxSize": 10240,
            "description": "Full content (if content tracking enabled)"
          },
          "configVersion": {
            "type": "string",
            "description": "Tracking config version when this was recorded"
          },
          "timestamp": {
            "type": "string",
            "format": "datetime"
          }
        }
      }
    }
  }
}
```

### Notes

- **No custom XRPCs**: Use standard ATProto record APIs for all operations
- **Content size limit**: 10KB max for interaction content
- **Extensibility**: `contentSchema` field allows cairns to document expected content structure
- **Config versioning**: `configVersion` in visitor records tracks which tracking config was active

---

## 10. Design Client Library API Surface ✓

**Purpose:** Define the developer experience for building cairns.

**Decisions:**
- [x] API design (methods, signatures, patterns)
- [x] Language(s) to support
- [x] Auth integration approach
- [x] Type definitions
- [x] Package structure

### Language

**TypeScript** to start. Other languages can be added later.

### Package Structure

```
@cairn-garden/types
├── TypeScript types for all lexicons
├── Validation functions
├── Content builders (prayer, memorial, etc.)
└── Zero runtime dependencies

@cairn-garden/sdk
├── CairnAgent class
├── ATProto integration
├── Depends on @atproto/api
└── Works in browser and server

@cairn-garden/oauth
├── OAuth flow helpers
├── Browser login flow
├── Server callback handling
└── Token storage utilities

@cairn-garden/react (future)
├── useCairn() hook
├── useBlessing() hook
├── <CairnInteraction /> component
└── <ConsentDialog /> component
```

### API Design (Class-Based)

```typescript
import { CairnAgent } from '@cairn-garden/sdk'

// Core SDK is token-agnostic - you pass a session
const agent = new CairnAgent({ session })

// --- Reading Cairns ---
const cairn = await agent.getCairn('@alice.bsky.social', 'forest-shrine')
const cairns = await agent.listCairns('@alice.bsky.social')
const cairnByCode = await agent.getCairnByShortCode('abc123')

// --- Creating Cairns (as creator) ---
await agent.createCairn({
  name: 'forest-shrine',
  type: 'prayer',
  title: 'Forest Shrine',
  blessing: { enabled: true, text: 'Peace be with you', symbol: '🕯️' },
  visitorTracking: { preset: 'anonymous' }
})

await agent.updateCairn(cairnUri, { ... })
await agent.deleteCairn(cairnUri, { redirect: 'new-name' })

// --- Interacting (as visitor) ---
await agent.interact(cairnUri, {
  content: { $type: 'prayer', $version: '1' },
  acceptBlessing: true
})

// --- Reading visitor's data ---
const blessing = await agent.getBlessing()
const history = await agent.getBlessingHistory()
const interactions = await agent.getInteractions()

// --- Creator: reading visitors ---
const visitors = await agent.getVisitors(cairnUri)
```

### OAuth Integration (Separate Package)

```typescript
import { createOAuthClient } from '@cairn-garden/oauth'

// Browser flow
const oauth = createOAuthClient({
  clientId: 'https://mycairn.com/oauth-client-metadata.json'
})
await oauth.login(handle) // handles redirect
const session = oauth.getSession()
const agent = new CairnAgent({ session })

// Server flow
import { createServerOAuthClient } from '@cairn-garden/oauth'
const oauth = createServerOAuthClient({
  clientId: '...',
  clientSecret: '...'  // or JWKS
})
const session = await oauth.handleCallback(code)
```

### Types Package

```typescript
import {
  CairnDefinition,
  Interaction,
  Blessing,
  Visitor,
  PrayerContent,
  MemorialContent,
  validateContent,
  createPrayerContent,
  createMemorialContent
} from '@cairn-garden/types'

// Validation
const result = validateContent(content, 'prayer')
if (!result.valid) {
  console.error(result.errors)
}

// Content builders
const content = createPrayerContent({
  intention: 'healing',
  text: 'Bless all beings'
})
```

### Error Handling

```typescript
import { CairnError, NetworkError, AuthError, ValidationError } from '@cairn-garden/sdk'

try {
  await agent.interact(cairnUri, content)
} catch (e) {
  if (e instanceof AuthError) {
    // Re-authenticate
  } else if (e instanceof ValidationError) {
    // Show validation errors to user
  } else if (e instanceof NetworkError) {
    // Retry or show offline message
  }
}
```

---

## 11. Plan Viewer Service Architecture and Tech Stack ✓

**Purpose:** Determine the technical implementation approach for the canonical viewer.

**Decisions:**
- [x] Technology stack
- [x] Database choice
- [x] Deployment plan
- [x] Key architecture decisions

### Technology Stack

| Layer | Choice | Notes |
|-------|--------|-------|
| **Framework** | Next.js 14+ | App Router, React Server Components |
| **Styling** | SRCL (Sacred) | github.com/internet-development/www-sacred |
| **Database** | SQLite → Turso | SQLite for dev, Turso (hosted SQLite) for prod |
| **ORM** | Drizzle or Prisma | Type-safe database access |
| **Auth** | @atproto/oauth-client-node | ATProto OAuth handling |
| **Hosting** | Self-hosted → Vercel | Self-host during dev, Vercel for production |

### Why Next.js

- React-based (required for SRCL)
- Great Vercel integration
- Server-side rendering (needed for OpenGraph)
- API routes for OAuth callbacks
- Good PWA support with next-pwa
- App Router for modern patterns

### Database Schema

```sql
-- Creator tokens for visitor tracking
CREATE TABLE creator_tokens (
  did TEXT PRIMARY KEY,
  access_token TEXT NOT NULL,
  refresh_token TEXT NOT NULL,
  expires_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Short code index for fast lookup
CREATE TABLE short_codes (
  code TEXT PRIMARY KEY,
  cairn_uri TEXT NOT NULL,
  creator_did TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Visitor consent preferences
CREATE TABLE consent_prefs (
  visitor_did TEXT NOT NULL,
  cairn_uri TEXT NOT NULL,
  config_version TEXT NOT NULL,
  dont_show_again BOOLEAN DEFAULT FALSE,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (visitor_did, cairn_uri)
);

-- Session storage for OAuth
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  did TEXT,
  access_token TEXT,
  refresh_token TEXT,
  expires_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│                    cairn.garden                         │
├─────────────────────────────────────────────────────────┤
│  Next.js App                                            │
│  ├── /app                                               │
│  │   ├── page.tsx (homepage)                           │
│  │   ├── @[handle]/[cairn]/page.tsx (cairn view)       │
│  │   ├── about/page.tsx                                │
│  │   └── api/                                          │
│  │       ├── auth/callback/route.ts                    │
│  │       └── interact/route.ts                         │
│  ├── /components (SRCL + custom)                       │
│  └── /lib                                              │
│       ├── cairn-agent.ts (SDK usage)                   │
│       ├── db.ts (SQLite/Turso)                         │
│       └── oauth.ts (ATProto OAuth)                     │
├─────────────────────────────────────────────────────────┤
│  SQLite/Turso Database                                  │
│  └── creator_tokens, short_codes, consent_prefs         │
└─────────────────────────────────────────────────────────┘
          │                              │
          ▼                              ▼
   ┌─────────────┐              ┌─────────────┐
   │ Creator PDS │              │ Visitor PDS │
   └─────────────┘              └─────────────┘
```

### Caching Strategy

- **Cairn definitions**: Cache in memory with 5-minute TTL
- **Handle → DID resolution**: Cache with 1-hour TTL
- **Short code lookups**: Database query (indexed, fast)
- **Static assets**: CDN via Vercel

### PWA Configuration

```js
// next.config.js with next-pwa
const withPWA = require('next-pwa')({
  dest: 'public',
  disable: process.env.NODE_ENV === 'development'
})

module.exports = withPWA({
  // Next.js config
})
```

### Deployment Stages

1. **Development**: Local Next.js + SQLite file
2. **Staging**: Self-hosted (Docker) + SQLite
3. **Production**: Vercel + Turso (or Vercel Postgres)

### Environment Variables

```env
# ATProto OAuth
OAUTH_CLIENT_ID=https://cairn.garden/oauth-client-metadata.json
OAUTH_REDIRECT_URI=https://cairn.garden/api/auth/callback

# Database
DATABASE_URL=file:./cairn.db  # or Turso URL

# App
NEXT_PUBLIC_APP_URL=https://cairn.garden
```

---

## 12. Design Custom Cairn Integration Patterns ✓

**Purpose:** Define how developers build their own cairn websites.

**Decisions:**
- [x] Integration patterns (library, API, templates)
- [x] Developer onboarding flow
- [x] Template/boilerplate designs
- [x] Privacy enforcement strategy
- [x] Documentation outline

### Two Integration Paths

#### Path A: Use cairn.garden Viewer (No Code)
1. Create cairn definition in your ATProto repo
2. Share link: `cairn.garden/@you/cairn-name`
3. Done - no hosting needed

#### Path B: Custom Website (Full Control)
1. Install SDK packages
2. Build custom website
3. Use SDK for ATProto interactions
4. Host on your own domain

### Custom Integration Flow

```bash
# Install packages
npm install @cairn-garden/sdk @cairn-garden/oauth @cairn-garden/types
```

```typescript
import { CairnAgent } from '@cairn-garden/sdk'
import { createOAuthClient } from '@cairn-garden/oauth'
import { createPrayerContent } from '@cairn-garden/types'

// Setup OAuth
const oauth = createOAuthClient({
  clientId: 'https://mycairn.com/oauth-client-metadata.json'
})

// Handle login
async function login(handle: string) {
  await oauth.login(handle)
}

// After OAuth callback
const session = oauth.getSession()
const agent = new CairnAgent({ session })

// Interact with cairn
await agent.interact(cairnUri, {
  content: createPrayerContent({ intention: 'peace' }),
  acceptBlessing: true,
  consentConfirmed: true
})
```

### Privacy Enforcement: Hybrid Approach

**Make it easy to do the right thing, warn when they don't, but don't hard block.**

```typescript
// SDK provides consent helpers
import { ConsentHelper } from '@cairn-garden/sdk'

const consent = new ConsentHelper(cairn)
const disclosure = consent.getDisclosure() // Returns what to show user

// If developer skips consent confirmation, SDK warns
await agent.interact(cairnUri, {
  content: {...}
  // Missing consentConfirmed - SDK logs warning:
  // "Warning: consentConfirmed not set. Ensure user has seen disclosure."
})

// Best practice - confirm consent
await agent.interact(cairnUri, {
  content: {...},
  consentConfirmed: true  // No warning
})
```

**Why not hard block:**
- Can't truly enforce client-side anyway
- Developers could fork/bypass
- Trust + guidance > false security

### Starter Templates

#### 1. Next.js Starter
```
cairn-starter-nextjs/
├── app/
│   ├── page.tsx (cairn view)
│   └── api/auth/callback/route.ts
├── components/
│   ├── CairnView.tsx
│   ├── ConsentDialog.tsx
│   └── InteractionButton.tsx
├── lib/
│   ├── cairn.ts
│   └── oauth.ts
└── README.md
```

#### 2. Plain HTML/JS Starter
```
cairn-starter-vanilla/
├── index.html
├── js/
│   ├── cairn.js (SDK bundle)
│   └── app.js
├── css/
│   └── styles.css
└── README.md
```

### Documentation Structure

**In-repo:**
- README.md - Quick start
- /docs - Detailed guides

**Docs site (Docusaurus or similar):**
```
docs.cairn.garden/
├── Getting Started
│   ├── What is Cairn?
│   ├── Quick Start (viewer)
│   └── Quick Start (custom)
├── Guides
│   ├── Creating Your First Cairn
│   ├── Custom Cairn Website
│   ├── Handling Consent
│   ├── Visitor Tracking
│   └── Blessings
├── API Reference
│   ├── @cairn-garden/sdk
│   ├── @cairn-garden/oauth
│   └── @cairn-garden/types
├── Lexicon Reference
│   └── All record schemas
└── Examples
    ├── Prayer Cairn
    ├── Memorial Wall
    └── Offering Pile
```

### Local Development

```bash
# Clone starter
git clone https://github.com/cairn-garden/starter-nextjs
cd starter-nextjs

# Install deps
npm install

# Create test cairn (uses local/test PDS)
npm run create-test-cairn

# Start dev server
npm run dev
```

### Best Practices Guide

Document these principles:
1. Always show consent before interaction
2. Accurately describe what data is collected
3. Respect user's blessing preferences
4. Handle errors gracefully
5. Test with real ATProto accounts before launch
6. Follow SRCL/Sacred design patterns for consistency (optional)

---

## Next Steps: Implementation

Design is complete! Here's the recommended implementation order:

### Phase 1: Foundation
1. [ ] Set up monorepo structure (packages/)
2. [ ] Create `@cairn-garden/types` package with lexicon types
3. [ ] Write lexicon JSON files for ATProto
4. [ ] Set up basic Next.js app with SRCL

### Phase 2: Core SDK
5. [ ] Implement `@cairn-garden/sdk` with CairnAgent
6. [ ] Implement `@cairn-garden/oauth` helpers
7. [ ] Write tests for SDK

### Phase 3: Viewer Service
8. [ ] Build cairn viewing pages
9. [ ] Implement OAuth flow
10. [ ] Add database (SQLite)
11. [ ] Build consent disclosure UI
12. [ ] Build interaction flow

### Phase 4: Polish
13. [ ] Add PWA support
14. [ ] Add OpenGraph meta tags
15. [ ] Add QR code generation
16. [ ] Add short URL support

### Phase 5: Documentation & Launch
17. [ ] Write documentation site
18. [ ] Create starter templates
19. [ ] Deploy to Vercel
20. [ ] Launch!
