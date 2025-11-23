# Cairn - Design Planning Roadmap

This document outlines all the design decisions that need to be made before implementation begins. Each section contains key questions that must be answered to ensure a complete and coherent design.

## Status: In Progress

- [x] 1. Define Standard Cairn Types (Reference Templates)
- [x] 2. Design Content Schemas for Each Reference Template
- [x] 3. Finalize Blessing/Charm Mechanism
- [ ] 4. Design Visitor Tracking Configurations
- [ ] 5. Define OAuth Scopes and Permissions
- [ ] 6. Design Consent Disclosure UX
- [ ] 7. Plan Error Handling and Edge Cases
- [ ] 8. Design Viewer Service URL Routing
- [ ] 9. Finalize Lexicon Schemas
- [ ] 10. Design Client Library API
- [ ] 11. Plan Viewer Service Architecture
- [ ] 12. Design Custom Cairn Integration

---

## 1. Define Standard Cairn Types (Reference Templates) ✅

**Purpose:** Establish the 3-5 core cairn types that will be supported out of the box.

**Questions to Answer:**
- What standard types will we support initially? (prayer, memorial, offering, ?)
- What's the core purpose and experience of each type?
- What user actions does each type support?
- Which types need visitor tracking vs purely private?
- Are there cairn types that should NEVER have visitor tracking?
- What metaphors/language do we use for each type?

**Decisions:**
- [x] **Philosophy:** Types are NOT hardcoded into protocol - reference templates only
- [x] **Five Standard Reference Templates:**
  1. **Prayer** - Private contemplative space (no tracking default)
  2. **Memorial** - Public remembrance wall (public tracking default)
  3. **Offering** - Collective pile/shrine (anonymous tracking default)
  4. **Witness/Counter** - Anonymous "I was here" (count only)
  5. **Guestbook** - Casual messages with identity (semi-public default)
- [x] **Flexibility:** Anyone can create custom types with custom schemas
- [x] **Viewer Support:** Canonical viewer renders templates, falls back for custom types
- [x] **Evolution:** Templates can change over time without protocol changes

**See:** DESIGN.md section "Reference Templates vs Protocol Types" for full details

---

## 2. Design Content Schemas for Each Reference Template ✅

**Purpose:** Define the exact data structure of interaction content for each cairn type.

**Questions to Answer:**
- What fields does each cairn type's content include?
- **Prayer cairn:**
  - Just timestamp? Or allow private prayer text/intention?
  - Character limits?
  - Categories/tags?
- **Memorial cairn:**
  - Message text and character limits?
  - Name of person being remembered?
  - Date/relationship fields?
- **Offering cairn:**
  - What constitutes an offering in digital space?
  - Text? Symbol? Quantity?
- **[Other types]:**
  - Define content structure
- What's required vs optional for each?
- How do we version these schemas over time?
- Do we use content versioning (`$version` field)?
- Should there be shared base fields across all types?

**Decisions:**
- [x] **Include `$type` and `$version` in all content schemas** for identification and evolution
- [x] **Character limits:**
  - Prayer intention: 0-500 chars (optional)
  - Memorial message: 10-1000 chars (required)
  - Memorial inMemoryOf: 0-100 chars (optional)
  - Memorial relationship: 0-50 chars (optional)
  - Offering note: 0-200 chars (optional)
  - Guestbook message: 10-500 chars (required)
- [x] **Timestamp format:** ISO 8601 datetime (ATProto standard)
- [x] **No additional fields** - Keep schemas minimal (no locale, attachments, tags)
- [x] **Common offeringType values:** "flower", "candle", "stone", "incense", "water" (or custom)
- [x] **Validation rules documented** in DESIGN.md for each template

**See:** DESIGN.md section "Reference Templates vs Protocol Types" for complete schemas

---

## 3. Finalize Blessing/Charm Mechanism Behavior ✅

**Purpose:** Fully specify how the blessing/charm system works.

**Questions to Answer:**
- What exactly IS a blessing? What data does it contain?
- Is blessing content different per cairn type?
- Does every interaction automatically grant a blessing, or is it optional?
- Can users opt out of receiving blessings?
- What happens if a user visits a cairn but doesn't interact?
- Should blessing content be:
  - Same as interaction content?
  - Different/summary of interaction?
  - Creator-defined per cairn?
- What should blessing history show to users?
- Can users "restore" an old blessing as current?
- Should there be a way to view someone else's current blessing (if they make it public)?
- What's the UX for "carrying a blessing"?

**Decisions:**
- [x] **What is a blessing:** Creator-defined content (title, text, optional imagery) - a "charm you carry"
- [x] **Optional feature:** Not all cairns offer blessings - controlled by `blessing.enabled` in cairn definition
- [x] **Explicit acceptance:** Visitor must actively choose to accept or decline a blessing
- [x] **Independent of interactions:** Blessings separate from interactions (though typically received together)
- [x] **Data structure:**
  - `com.cairn.blessing.history` - TID-based collection containing all received blessings
  - `com.cairn.blessing` - Single "self" record that **points** to current blessing in history
  - Pointer pattern avoids data duplication
- [x] **History management:** History is a growing collection; current blessing updates its pointer
- [x] **Visibility:** Public by default (ATProto repos are public)
- [x] **Creator control:** Creators define blessing content in cairn definition, regardless of template
- [x] **Template recommendations:**
  - Prayer: Usually offer blessings
  - Memorial: Creator's choice
  - Offering: Often offer blessings
  - Witness: May offer simple blessing
  - Guestbook: Typically don't offer blessings

**See:** DESIGN.md section "Blessing/Charm Mechanism" for complete details

---

## 4. Design Visitor Tracking Configurations Per Cairn Type

**Purpose:** Define exactly what can be tracked and how creators configure it.

**Questions to Answer:**
- What are the exact `recordFields` options?
  - "timestamp" - when they visited
  - "content" - their interaction content
  - "identity" - their DID/handle
  - "preview" - excerpt of content
  - Any others?
- Do different cairn types have different default tracking settings?
  - Prayer: default to no tracking?
  - Memorial: default to public tracking?
- Can creators override defaults?
- What's the minimum info needed for each privacy level?
- Should there be preset configurations?
  - "Private" = no tracking
  - "Anonymous Counter" = timestamp only, no identity
  - "Guestbook" = identity + preview
  - "Public Memorial" = full content + identity
- Can tracking be changed after cairn creation?
- What happens to existing visitor records if tracking is disabled?

**Decisions:**
- [ ] Complete list of recordFields
- [ ] Default tracking per cairn type
- [ ] Preset configurations
- [ ] Mutability rules
- [ ] Migration strategy for config changes

---

## 5. Define OAuth Scopes and Permission Requirements

**Purpose:** Specify the exact ATProto OAuth implementation and permission model.

**Questions to Answer:**
- What ATProto OAuth scopes do we request?
  - Read vs write permissions
  - Specific collection scopes if possible
- Can we scope to `com.cairn.*` collections only?
- How long are visitor OAuth tokens valid?
  - Session-only?
  - Persistent for repeat visits?
- How do we handle token refresh?
- What happens when creator revokes viewer service access?
  - Can visitors still interact?
  - Does cairn become read-only?
- For self-hosted cairns, what credentials do they need?
- Should there be different permission levels?
  - Read cairn definition
  - Write interaction
  - Write visitor record
- What's the OAuth callback flow?
- How do we store creator credentials securely?

**Decisions:**
- [ ] OAuth scope definitions
- [ ] Token lifetime and refresh strategy
- [ ] Credential storage architecture
- [ ] Revocation handling
- [ ] Self-hosted auth model

---

## 6. Design Consent Disclosure UX Flows

**Purpose:** Create clear, user-friendly consent interfaces.

**Questions to Answer:**
- What exactly does the consent UI show before interaction?
- Different disclosures for different privacy levels?
  - Private: "This will only be recorded in your repo"
  - Public: "Your message will be visible to all visitors"
- How do we preview what will be written?
- Can users see/edit their interaction before confirming?
- What about first-time vs returning visitors?
  - Remember consent preferences?
  - Re-prompt each time?
- How do we explain ATProto/repo concepts to non-technical users?
- What if a visitor doesn't have an ATProto account yet?
- Should there be a "learn more" section?
- How do we show visitor tracking configuration clearly?
- Mobile vs desktop UX considerations?

**Decisions:**
- [ ] Consent UI wireframes/mockups
- [ ] Copy/messaging for each privacy level
- [ ] Preview mechanism
- [ ] Consent persistence strategy
- [ ] Onboarding flow for new users
- [ ] Responsive design approach

---

## 7. Plan Error Handling and Edge Cases

**Purpose:** Identify failure modes and design resilient behavior.

**Questions to Answer:**
- What if visitor's PDS is unreachable during interaction?
- What if creator's credentials expire mid-interaction?
- Handle collision: visitor already has a cairn with same name?
- What if interaction write succeeds but visitor tracking write fails?
  - Partial state - how to handle?
  - Retry logic?
  - Rollback strategy?
- What if blessing update fails?
- What if visitor's repo is full/quota exceeded?
- How to handle network timeouts?
- What if cairn definition is malformed?
- What if required fields are missing?
- Rate limiting: too many interactions in short time?
- Concurrent interactions to same cairn?
- What if visitor navigates away mid-interaction?
- How to handle ATProto protocol version mismatches?
- What if visitor's PDS doesn't support required lexicons?

**Decisions:**
- [ ] Error taxonomy and handling strategies
- [ ] Retry policies
- [ ] Rollback mechanisms
- [ ] User-facing error messages
- [ ] Logging and monitoring approach
- [ ] Graceful degradation strategies

---

## 8. Design Viewer Service URL Routing and Resolution

**Purpose:** Define exact URL structure and lookup behavior.

**Questions to Answer:**
- Exact URL patterns: `cairn.app/:handle/:id`?
  - Alternative patterns?
  - Support for subdomain routing?
- How to distinguish TID vs name in URL routes?
  - Pattern matching (TID is 13 chars base32)?
  - Try name first, fall back to TID?
- Handle redirects for deleted cairns?
  - Tombstone page?
  - 410 Gone status?
- What about cairns that change names?
  - Old name still works?
  - Redirect to new name?
- 404 behavior and error pages?
  - Helpful messaging
  - Suggest similar cairns?
- Should there be short URLs?
  - `cairn.app/c/abc123`?
- SEO considerations?
- OpenGraph metadata for sharing?
- QR code support for physical cairns?
- Permalink stability guarantees?

**Decisions:**
- [ ] URL schema and routing rules
- [ ] TID vs name resolution algorithm
- [ ] HTTP status codes for various scenarios
- [ ] Redirect policies
- [ ] Error page designs
- [ ] Metadata/sharing strategy

---

## 9. Finalize All Lexicon Schemas with Complete Validation Rules

**Purpose:** Lock down the exact ATProto lexicon definitions before implementation.

**Questions to Answer:**
- All field types, lengths, and validation rules specified?
- Required vs optional fields clearly marked?
- Proper blob handling for images?
  - Max file size?
  - Accepted formats?
  - Storage location?
- Index requirements for efficient queries?
- All refs and unions properly defined?
- Backward compatibility considerations?
- What about future extensibility?
- Are there any protocol-level constraints we're missing?
- Should we define any XRPCs (remote procedure calls)?
- Do we need any query/list endpoints?

**Decisions:**
- [ ] Complete com.cairn.definition schema
- [ ] Complete com.cairn.interaction schema
- [ ] Complete com.cairn.blessing schema
- [ ] Complete com.cairn.blessing.history schema
- [ ] Complete com.cairn.visitor schema
- [ ] Any additional lexicons needed
- [ ] XRPC definitions if needed
- [ ] Validation test cases

---

## 10. Design Client Library API Surface

**Purpose:** Define the developer experience for building cairns.

**Questions to Answer:**
- Language: TypeScript only? Or multiple languages?
- Class-based vs functional API?
  - `new CairnClient()` vs `createCairn()`
- Example method signatures:
  - Creating a cairn
  - Recording an interaction
  - Fetching cairn definition
  - Listing visitor records
- How does auth work in the library?
  - Pass tokens directly?
  - Library handles OAuth flow?
- Error types and handling?
- TypeScript types for all content schemas?
- Helper utilities?
  - Validation functions
  - Content builders
- Should there be a CLI tool?
- Documentation approach?
- Example code snippets?
- Testing utilities?

**Decisions:**
- [ ] API design (methods, signatures, patterns)
- [ ] Language(s) to support
- [ ] Auth integration approach
- [ ] Type definitions
- [ ] Error handling strategy
- [ ] Documentation plan
- [ ] Example projects

---

## 11. Plan Viewer Service Architecture and Tech Stack

**Purpose:** Determine the technical implementation approach for the canonical viewer.

**Questions to Answer:**
- Backend framework?
  - Node.js/Express?
  - Deno?
  - Other?
- Frontend framework?
  - React?
  - Svelte?
  - Plain HTML/CSS/JS?
- State management approach?
- Caching strategy for cairn definitions?
  - Redis?
  - In-memory?
  - TTL?
- Database needed for creator credentials?
  - PostgreSQL?
  - SQLite?
  - Key-value store?
- Deployment strategy?
  - Cloud platform?
  - Containerization?
  - Static hosting for frontend?
- How to handle ATProto client in backend?
- Session management?
- Asset hosting for images?
- CDN strategy?
- Monitoring and observability?
- Cost considerations?

**Decisions:**
- [ ] Technology stack
- [ ] Architecture diagram
- [ ] Data flow diagrams
- [ ] Caching strategy
- [ ] Database schema
- [ ] Deployment plan
- [ ] Scalability considerations

---

## 12. Design Custom Cairn Integration Patterns

**Purpose:** Define how developers build their own cairn websites.

**Questions to Answer:**
- What does the custom cairn developer flow look like?
  - Install npm package?
  - Import CDN script?
  - Clone template repo?
- Do they import a package, or hit an API?
  - Client-side library?
  - Server-side SDK?
  - REST API?
- How much freedom vs guardrails?
  - Can they completely customize?
  - Must they follow certain patterns?
- Example templates/boilerplates?
  - Prayer cairn template
  - Memorial wall template
  - Minimal starter
- How to enforce privacy requirements?
  - Validation in library?
  - User education?
  - Community guidelines?
- Documentation and tutorials?
- How to test custom cairns locally?
- Deployment guides?
- Best practices guide?

**Decisions:**
- [ ] Integration patterns (library, API, templates)
- [ ] Developer onboarding flow
- [ ] Template/boilerplate designs
- [ ] Privacy enforcement strategy
- [ ] Documentation outline
- [ ] Testing approach
- [ ] Example custom cairn projects

---

## Next Steps

1. Review this planning document
2. Identify dependencies between tasks
3. Prioritize tasks in order
4. Work through each section systematically
5. Document all decisions
6. Review complete design before implementation
