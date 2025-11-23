# Cairn - Design Decisions

## Core Architecture

### Cairn Identity Model (Option C)
Cairns are tied to their creator's DID, not independent entities.

**Structure:**
- Creator has a DID (e.g., `did:plc:abc123`)
- Creator's repo contains `com.cairn.definition` records
- Each cairn has a unique `cairnId` (e.g., "forest-shrine")
- Cairn is referenced by: `creatorDID + cairnId`

**Why this approach:**
- No need for separate DIDs/PDS hosting per cairn
- One creator can manage multiple cairns
- Cairn has provenance (you know who created it)
- Uses existing ATProto identity infrastructure

## Reference Templates vs Protocol Types

**Philosophy:** Cairn types are NOT hardcoded into the protocol. The system is designed for extensibility and creativity.

**Protocol Level (Flexible):**
- The `type` field in `com.cairn.definition` is a free-form string
- The `content` field in `com.cairn.interaction` is `"type": "unknown"` (any valid JSON)
- Anyone can create custom types with custom content schemas
- No protocol-level restrictions on what a cairn can be

**Reference Templates (Opinionated Guidance):**
We provide standard reference templates as starting points:

1. **Prayer Template** - Private contemplative space for prayer/intention
   - Privacy default: Private (no visitor tracking)
   - Recommended tracking: Optional anonymous counting only
   - Content schema:
     ```typescript
     {
       "$type": "com.cairn.templates.prayer",
       "$version": 1,
       "intention"?: string,      // Optional, 0-500 chars
       "timestamp": string        // ISO 8601 datetime
     }
     ```

2. **Memorial Template** - Public remembrance wall for leaving messages
   - Privacy default: Public tracking (identity + content visible)
   - Recommended tracking: Public or semi-public
   - Content schema:
     ```typescript
     {
       "$type": "com.cairn.templates.memorial",
       "$version": 1,
       "message": string,         // Required, 10-1000 chars
       "inMemoryOf"?: string,     // Optional, 0-100 chars
       "relationship"?: string,   // Optional, 0-50 chars
       "timestamp": string        // ISO 8601 datetime
     }
     ```

3. **Offering Template** - Add to a collective pile/shrine (digital offering)
   - Privacy default: Anonymous tracking (count visible, not identity)
   - Recommended tracking: Anonymous counting to show pile size
   - Content schema:
     ```typescript
     {
       "$type": "com.cairn.templates.offering",
       "$version": 1,
       "offeringType": string,    // Required: "flower", "candle", "stone", etc.
       "note"?: string,           // Optional, 0-200 chars
       "timestamp": string        // ISO 8601 datetime
     }
     ```

4. **Witness/Counter Template** - Mark presence, "I was here"
   - Privacy default: Anonymous tracking (total count visible)
   - Recommended tracking: Count only, no identity
   - Content schema:
     ```typescript
     {
       "$type": "com.cairn.templates.witness",
       "$version": 1,
       "timestamp": string        // ISO 8601 datetime
     }
     ```

5. **Guestbook Template** - Sign in and leave a casual message
   - Privacy default: Semi-public (identity + preview visible)
   - Recommended tracking: Identity tracking encouraged
   - Content schema:
     ```typescript
     {
       "$type": "com.cairn.templates.guestbook",
       "$version": 1,
       "message": string,         // Required, 10-500 chars
       "timestamp": string        // ISO 8601 datetime
     }
     ```

**Content Schema Conventions:**
- All templates include `$type` and `$version` for identification and evolution
- Timestamps use ISO 8601 datetime format (ATProto standard)
- Character limits balance expressiveness with data minimization
- Optional fields marked with `?` TypeScript notation

**Key Points:**
- Templates are just suggestions, not requirements
- Canonical viewer provides built-in rendering for templates
- Custom types fall back to generic rendering or use custom viewers
- Templates can evolve over time without protocol changes
- Creators can customize templates or invent entirely new patterns

## Blessing/Charm Mechanism

**Philosophy:** A blessing is like "a charm you carry around" - a spiritual gift from the last cairn you visited.

### How Blessings Work

**Creator Side:**
- Cairns optionally offer a blessing via `blessing` config in `com.cairn.definition`
- Creator defines: title (e.g., "Blessing of Peace"), text message, optional imagery
- Not all cairns need to offer blessings - it's entirely optional
- Reference templates suggest defaults but creators always decide

**Visitor Side:**
- When visiting a cairn with blessings enabled, visitor sees acceptance UI
- **Explicit acceptance required** - visitor must actively choose to receive
- If accepted:
  - Blessing added to `com.cairn.blessing.history` (growing collection)
  - `com.cairn.blessing` (current) updated to point to new blessing
- If declined: no blessing records created

**Data Structure:**
- `com.cairn.blessing.history` - TID-based collection containing all received blessings
- `com.cairn.blessing` - Single "self" record pointing to current blessing in history
- Avoids data duplication via pointer pattern

**Relationship to Interactions:**
- Blessings are **independent** of interactions (separate concerns)
- Typically received together (interact + receive blessing)
- But could receive blessing without interacting, or interact without blessing
- Creator controls both behaviors independently

**Visibility:**
- ATProto repos are public by default
- Blessings visible to anyone who queries the visitor's repo
- Visitors aware of this via consent disclosure

**Template Recommendations:**
- Prayer cairns: Usually offer blessings (spiritual guidance)
- Memorial cairns: May or may not offer blessings (creator's choice)
- Offering cairns: Often offer blessings (acknowledgment of contribution)
- Witness cairns: May offer simple blessing (validation of presence)
- Guestbook cairns: Typically don't offer blessings (casual interaction)

## Privacy, Transparency, and Consent

**Core Principle:** Cairn is built with privacy, transparency, and informed consent as fundamental values. Every interaction must be clear about what data is collected, where it's stored, and who can access it.

### User Data Ownership
- All user interaction data lives in the **user's own ATProto repo**
- Users maintain full control and can delete their data at any time
- Cairns never collect data without explicit user consent
- Users can audit their interaction history through their PDS

### Consent Model

#### Creator Consent (Cairn Definition)
When creating a cairn, creators explicitly choose:
- **Visitor Tracking:** Whether to record visitor interactions in their repo
- **What Data:** Exactly what fields are recorded (timestamp, message content, identity, etc.)
- **Visibility:** Who can see visitor data (public, creator-only, or private)

Creators must authenticate the viewer service with their repo if enabling visitor tracking.

#### Visitor Consent (Interaction Flow)
Before any interaction, visitors see a clear disclosure:
```
Interacting with this cairn will:
✓ Record [interaction type] in YOUR repo (private to you)
✓ Share [specific data] with the cairn creator
✓ Add you to [visibility level] visitor list

[Cancel] [I Understand, Continue]
```

Visitors must explicitly consent to:
1. Writing data to their own repo
2. Sharing data with the cairn creator (if visitor tracking is enabled)
3. The visibility level of their interaction

### Privacy Levels

Cairns can operate at different privacy levels:

**1. Private Cairn (No Visitor Tracking)**
- Interaction stored only in visitor's repo
- Creator has no record of who visited
- Purely personal/meditative experience
- Example: Personal prayer cairn

**2. Anonymous Tracking**
- Creator records that an interaction occurred
- No visitor identity stored
- Creator sees metrics ("50 visits") but not identities
- Example: Counter cairn, gratitude pile

**3. Semi-Public Tracking**
- Visitor identity recorded with explicit consent
- Content shared but visibility limited
- Creator can see who visited
- Example: Guestbook cairn

**4. Public Tracking**
- Full visitor record with identity
- Content visible to all future visitors
- Clear disclosure of public nature
- Example: Memorial wall, community message board

### Transparency Requirements

**For Viewer Service:**
- Open source implementation
- Clear documentation of data flows
- Audit logs for creator/visitor actions
- No hidden data collection

**For Custom Cairns:**
- Must display privacy policy before interaction
- Must accurately represent what data is collected
- Should use standard cairn types when possible
- Custom content types require enhanced consent disclosure

### Authentication & Authorization

**Visitor Authentication:**
- OAuth flow with user's PDS
- Scoped to writing cairn collections only
- Token valid for single session
- No persistent storage of visitor credentials

**Creator Authentication:**
- OAuth flow for visitor tracking features
- Creator grants viewer service permission to write visitor records
- Credentials stored securely by service
- Revocable at any time

**Dual Authentication for Interactions:**
When visitor tracking is enabled, an interaction requires:
1. Visitor's OAuth token (to write to their repo)
2. Creator's stored credentials (to write visitor pointer)

This dual-authorization ensures both parties consent to the data flow.

### Data Minimization
- Only collect data necessary for the cairn's purpose
- Default to minimal tracking
- Provide sensible size limits (10KB max for custom content)
- Encourage ephemeral interactions where appropriate

## Data Model & Lexicon Structures

### com.cairn.definition (Creator's Repo)
```json
{
  "lexicon": 1,
  "id": "com.cairn.definition",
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
            "pattern": "^[a-z0-9-]+$",
            "description": "URL-safe identifier (e.g., 'forest-shrine'). Should be unique per creator."
          },
          "type": {
            "type": "string",
            "description": "Cairn type: prayer, memorial, offering, etc."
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
            "accept": ["image/*"]
          },
          "imageAlt": {
            "type": "string",
            "maxLength": 500
          },
          "config": {
            "type": "unknown",
            "description": "Type-specific configuration"
          },
          "visitorTracking": {
            "type": "ref",
            "ref": "#visitorTrackingConfig"
          },
          "blessing": {
            "type": "ref",
            "ref": "#blessingConfig"
          },
          "createdAt": {
            "type": "string",
            "format": "datetime"
          }
        }
      }
    },
    "visitorTrackingConfig": {
      "type": "object",
      "properties": {
        "enabled": {
          "type": "boolean",
          "description": "Whether to record visitor interactions"
        },
        "recordFields": {
          "type": "array",
          "items": { "type": "string" },
          "description": "Which fields to record: timestamp, content, identity, etc."
        },
        "visibility": {
          "type": "string",
          "enum": ["private", "creator-only", "public"],
          "description": "Who can view visitor records"
        }
      }
    },
    "blessingConfig": {
      "type": "object",
      "properties": {
        "enabled": {
          "type": "boolean",
          "description": "Whether this cairn offers a blessing to visitors"
        },
        "title": {
          "type": "string",
          "maxLength": 100,
          "description": "Title of the blessing (e.g., 'Blessing of Peace')"
        },
        "text": {
          "type": "string",
          "maxLength": 1000,
          "description": "The blessing message bestowed upon visitors"
        },
        "imagery": {
          "type": "blob",
          "accept": ["image/*"],
          "description": "Optional image associated with the blessing"
        }
      }
    }
  }
}
```

**Key Points:**
- Record key (rkey) is a TID (auto-generated, globally unique)
- `name` field provides human-friendly identifier
- URLs support both: `cairn.app/handle/forest-shrine` OR `cairn.app/handle/3jzfcijpj2z2a`
- TID-based lookup is direct fetch (fast)
- Name-based lookup requires listing/filtering (slower but prettier)
- `visitorTracking` config controls if/how visitor interactions are recorded in creator's repo
- Optional field - cairns without visitor tracking are purely private to visitors

### com.cairn.interaction (User's Repo)
```json
{
  "lexicon": 1,
  "id": "com.cairn.interaction",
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
            "description": "Strong ref: at://did:plc:abc/com.cairn.definition/tid"
          },
          "content": {
            "type": "unknown",
            "description": "Type-specific interaction data"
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

**Key Points:**
- Collection that grows over time
- Uses ATProto strong references (at-uri) to reference cairns
- Content is flexible per cairn type

### com.cairn.blessing.history (User's Repo - History Collection)
```json
{
  "lexicon": 1,
  "id": "com.cairn.blessing.history",
  "defs": {
    "main": {
      "type": "record",
      "key": "tid",
      "record": {
        "type": "object",
        "required": ["cairn", "blessing", "receivedAt"],
        "properties": {
          "cairn": {
            "type": "string",
            "format": "at-uri",
            "description": "Reference to the cairn that granted this blessing"
          },
          "blessing": {
            "type": "object",
            "required": ["title", "text"],
            "properties": {
              "title": {
                "type": "string",
                "maxLength": 100
              },
              "text": {
                "type": "string",
                "maxLength": 1000
              },
              "imagery": {
                "type": "blob",
                "accept": ["image/*"]
              }
            },
            "description": "The actual blessing content from the cairn's definition"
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

**Key Points:**
- TID-based collection that grows over time
- Contains the actual blessing data (title, text, optional imagery)
- Each record represents a blessing received from a cairn
- Maintains complete history of all blessings received

### com.cairn.blessing (User's Repo - Current Pointer)
```json
{
  "lexicon": 1,
  "id": "com.cairn.blessing",
  "defs": {
    "main": {
      "type": "record",
      "key": "literal:self",
      "record": {
        "type": "object",
        "required": ["currentBlessing", "updatedAt"],
        "properties": {
          "currentBlessing": {
            "type": "string",
            "format": "at-uri",
            "description": "Strong ref to current blessing in history: at://my.did/com.cairn.blessing.history/tid"
          },
          "updatedAt": {
            "type": "string",
            "format": "datetime"
          }
        }
      }
    }
  }
}
```

**Key Points:**
- Single record with fixed rkey "self"
- Just a pointer to the current blessing in history collection
- Avoids data duplication
- Updated when user accepts a new blessing

### com.cairn.visitor (Creator's Repo - Optional)
```json
{
  "lexicon": 1,
  "id": "com.cairn.visitor",
  "defs": {
    "main": {
      "type": "record",
      "key": "tid",
      "record": {
        "type": "object",
        "required": ["interaction", "timestamp"],
        "properties": {
          "interaction": {
            "type": "string",
            "format": "at-uri",
            "description": "Strong ref to visitor's interaction: at://visitor.did/com.cairn.interaction/tid"
          },
          "visitor": {
            "type": "string",
            "format": "did",
            "description": "Visitor's DID (optional, only if tracking identity)"
          },
          "preview": {
            "type": "string",
            "maxLength": 500,
            "description": "Optional preview/excerpt of interaction content"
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

**Key Points:**
- Only created if cairn has visitor tracking enabled
- Contains pointer (at-uri) to visitor's interaction record
- May include visitor identity depending on privacy level
- Preview field for displaying visitor content (e.g., memorial messages)
- Follows ATProto pattern similar to "likes" on Bluesky posts

### Interaction Flow
1. User visits cairn and views consent disclosure
2. User approves interaction
3. Cairn website writes `com.cairn.interaction` to visitor's repo (using visitor's OAuth token)
4. If visitor tracking enabled: Cairn website writes `com.cairn.visitor` to creator's repo (using creator's stored credentials)

### Blessing Flow
1. **If cairn has `blessing.enabled = true`:** Show blessing acceptance UI to visitor
2. **Visitor chooses to accept or decline:**
   - If declined: No blessing records created
   - If accepted:
     - Create new record in `com.cairn.blessing.history` with blessing content
     - Update `com.cairn.blessing` pointer to reference the new history record
3. **Blessings are independent of interactions** (though typically received together)
4. **Explicit acceptance required:** Visitors must actively choose to receive a blessing
5. **Public by default:** ATProto repos are public, so blessings are visible to anyone

## Deployment Paths

### Path 1: Canonical Viewer (Convenience)
- Creator defines cairn in their repo
- Users visit: `cairn.app/creator.handle/cairnId`
- Viewer fetches definition and renders interface
- No hosting required by creator
- **Implementation:** Simple web service (NOT an AppView initially)
  - Fetches specific records via ATProto HTTP APIs
  - No indexing or firehose subscription needed

### Path 2: Custom Self-Hosted Site (Control)
- Creator defines cairn in their repo (same record format)
- Creator builds custom website with their own design
- Site uses cairn library to fetch definition and handle interactions
- Full creative control, custom domain, unique features

### Key Point
Cairn definition **always lives in creator's ATProto repo** regardless of deployment path.
- Same cairn viewable through multiple interfaces
- Single source of truth
- Enables alternative viewers (mobile apps, CLI tools, etc.)

## What We're Building

### 1. Lexicon Definitions
ATProto schema for:
- `com.cairn.definition` (creator's repo)
- `com.cairn.interaction` (visitor's repo)
- `com.cairn.blessing` (visitor's repo - current)
- `com.cairn.blessing.history` (visitor's repo - archive)
- `com.cairn.visitor` (creator's repo - optional, for tracking)

### 2. Client Library (JS/TypeScript)
- Handles ATProto authentication
- Writes cairn definitions to creator's repo
- Writes interactions/blessings to visitor's repo
- Helper functions for common cairn patterns

### 3. Reference Viewer Service
- Canonical minimal viewer (not an AppView)
- Fetches and renders cairns by creator + cairnId
- Reference implementation for custom builders

### 4. Documentation
- How to create cairn definitions
- How to use the viewer service
- How to build custom cairn sites
- Examples for common patterns (prayer, memorial, offering)

## Future Considerations

### Potential AppView Layer
If the ecosystem grows, could add:
- Discovery/browsing of all cairns
- Search by type, creator, etc.
- Activity metrics and leaderboards
- Would require firehose subscription and indexing

### Design Philosophy
- **Privacy first:** No data collection without explicit, informed consent
- **Transparency:** Clear disclosure of what data is collected and who can see it
- **User ownership:** All interaction data lives in the user's own repo
- **Protocol over platform:** Open standards, not walled gardens
- **Creator empowerment:** Flexibility in presentation and experience
- **Data minimization:** Only collect what's necessary for the cairn's purpose
