# Soob plans page with Yusr voice assistant

An English, responsive Soob plans-page prototype with the simplified multilingual Yusr voice experience.

This folder contains only the website UI. It is separate from the agent and telecom tools in the repository's `src/` folder.

Run it locally:

```bash
cd ui
python3 -m http.server 3000
```

Then open `http://localhost:3000`.

## Voice integration

```js
SoobVoiceWidget.on("callstart", (event) => {
  voiceAgent.connect({ autoDetectLanguage: event.detail.autoDetect });
});

SoobVoiceWidget.on("callend", () => voiceAgent.disconnect());
SoobVoiceWidget.on("mutechange", (event) => voiceAgent.setMuted(event.detail.muted));

SoobVoiceWidget.setDetectedLanguage("English", "en");
SoobVoiceWidget.setStatus("Thinking…", "One moment please.");
```

Window events are also dispatched with the `soobyusr:` prefix.
