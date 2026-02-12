# Claude-Mem OpenCode Plugin

OpenCode plugin for Claude-Mem providing persistent memory across sessions.

## Features

- **Automatic Context Injection**: Memory context injected into system prompts via `experimental.chat.system.transform`
- **Tool Execution Capture**: File-modifying tools (edit, write, bash, shell) recorded as observations
- **Session Lifecycle Management**: Sessions tracked from creation to idle

## Installation

### Local Development

Add to your `opencode.json`:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugin": [
    "file://./opencode"
  ]
}
```

### Prerequisites

- Claude-Mem Worker running on port 37777
- OpenCode with plugin support

## How It Works

### Hooks Used

| Hook | Purpose |
|------|---------|
| `event` | Session created/idle lifecycle |
| `tool.execute.after` | Capture tool execution results |
| `experimental.chat.system.transform` | Inject memory context |

### Tool Whitelist

Only file-modifying tools are captured:
- `edit` - File edits
- `write` - File writes
- `bash` - Shell commands
- `shell` - Shell commands

## Development

```bash
# Install dependencies
cd opencode && bun install

# Run tests
bun test

# Type check
bun run tsc --noEmit

# Build
bun run build
```

## Architecture

```
opencode/
├── src/
│   ├── index.ts           # Plugin entry point
│   ├── worker-manager.ts  # Worker health check
│   ├── context-injector.ts # Context fetch/inject
│   └── event-handler.ts   # Session lifecycle
├── package.json
└── tsconfig.json
```

## API

### Worker Endpoints Used

- `GET /api/health` - Health check
- `POST /api/sessions/init` - Initialize session
- `POST /api/sessions/:id/observations` - Save observation
- `POST /api/sessions/:id/complete` - Complete session
- `GET /api/context/inject` - Fetch context

## License

AGPL-3.0 - See [LICENSE](../LICENSE)
