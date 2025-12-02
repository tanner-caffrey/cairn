# Cairn - Design Overview

> **Detailed specifications:** See [DESIGN_PLANNING.md](./DESIGN_PLANNING.md) for complete technical details.

## What is Cairn?

A cairn is a digital shrine or memorial that people can visit and interact with. Each interaction leaves a record in the visitor's ATProto repo, and optionally notifies the cairn's creator. Visitors "carry" a blessing from the last cairn they visited.

**Domain:** `cairn.garden`

## Core Concepts

### Cairn Identity
- Cairns are tied to their creator's DID (not separate entities)
- Creator's repo contains `garden.cairn.definition` records
- Referenced by: `creatorDID + cairnName`

### Lexicon Namespace
All records use the `garden.cairn.*` namespace:
- `garden.cairn.definition` - Cairn configuration (creator's repo)
- `garden.cairn.interaction` - Visit records (visitor's repo)
- `garden.cairn.blessing` - Current blessing carried (visitor's repo)
- `garden.cairn.history` - Past blessings (visitor's repo)
- `garden.cairn.visitor` - Visitor tracking (creator's repo, optional)

### Suggested Cairn Types
Reference implementations (not enforced):
- **prayer** - Personal spiritual practice, private by default
- **memorial** - Honor someone, public messages
- **offering** - Leave something behind, anonymous by default
- **witness** - Simply mark "I was here"

## Privacy & Consent

**Core principle:** Privacy, transparency, and informed consent in all interactions.

- All user data lives in the user's own ATProto repo
- Visitor tracking requires explicit opt-in from both creator AND visitor
- Clear disclosure before any interaction
- Four privacy levels: private, anonymous, guestbook, full

## Architecture

### Two Paths
1. **cairn.garden Viewer** - No code needed, just create definition and share link
2. **Custom Website** - Full control using SDK packages

### Tech Stack (Viewer Service)
- **Framework:** Next.js 14+ with App Router
- **Styling:** SRCL (Sacred)
- **Database:** SQLite (dev) → Turso (prod)
- **Hosting:** Self-hosted → Vercel
- **Auth:** ATProto OAuth (confidential client)

### SDK Packages
```
@cairn-garden/types   - TypeScript types, validation
@cairn-garden/sdk     - CairnAgent, ATProto integration
@cairn-garden/oauth   - OAuth flow helpers
```

## Design Philosophy

- **Privacy first:** No data collection without explicit consent
- **Transparency:** Clear disclosure of what's collected
- **User ownership:** Data lives in user's own repo
- **Protocol over platform:** Open standards, portable data
- **Creator empowerment:** Flexibility in presentation
- **Data minimization:** Only collect what's necessary
