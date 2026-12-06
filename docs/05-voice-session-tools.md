# Connecting the mock tools to a voice session

`VoiceToolSession` is the bridge between the live voice model and Yusr's telecom tools. Create one instance for every voice conversation. The instance owns the demo state, exposes OpenAI/OpenRouter-compatible function definitions, and keeps UI cards separate from model-visible tool results.

## Start a voice conversation

```ts
import { createVoiceToolSession } from "yusr";

const session = createVoiceToolSession({
  scenario: "ready_order",
  onEvent(event) {
    if (event.type === "card") browserSocket.send(JSON.stringify(event));
  },
});

const tools = session.definitions;
// Pass `tools` when creating the OpenRouter/OpenAI voice-model request.
```

Use `empty` for plan browsing, `ready_order` for eSIM resend/manual activation, and `active_line_8gb` for upgrades. The demo buttons can call `session.reset("ready_order")` or `session.reset("active_line_8gb")` before opening the microphone.

## Execute model tool calls

When the model returns a function call, execute it and append only `toolMessage` to model history:

```ts
for (const toolCall of assistantMessage.tool_calls ?? []) {
  const execution = session.execute(toolCall);

  modelMessages.push(execution.toolMessage);

  // Send the card to the browser over SSE/WebSocket; never put it in modelMessages.
  if (execution.card) browserSocket.send(JSON.stringify({ type: "card", card: execution.card }));
}
```

`executeAll()` is available when a provider returns several tool calls together.

## Confirm upgrades from the UI only

`quote_upgrade` creates an offer but never changes the line. Render the returned `upgrade_quote` card with a confirm button. The button calls a protected server endpoint, which invokes:

```ts
const result = session.confirmUpgradeFromUi(quoteId);
```

There is deliberately no `confirm_upgrade` model tool. This prevents a spoken response or model decision from applying a plan change without a user click.

## Browser widget bridge

The current website widgets expose integration APIs:

```ts
SoobVoiceWidget.on("callstart", () => openVoiceSession());
SoobVoiceWidget.on("callend", () => closeVoiceSession());
SoobVoiceWidget.on("mutechange", (event) => microphone.setMuted(event.detail.muted));

// While a tool is running:
SoobVoiceWidget.setStatus("Checking your order…", "One moment please.");

// After language detection:
SoobVoiceWidget.setDetectedLanguage("English", "en");
```

Use the same pattern with `VirginVoiceWidget` on the Virgin prototype.

## Safety boundary

- `agentResult` and `toolMessage.content` may be sent to the model and spoken.
- `card` is UI-only. Manual activation codes and SM-DP+ data appear only here.
- State belongs to one voice session. Do not reuse it between customers.
- Upgrade confirmation must be authenticated and initiated by the card button.
