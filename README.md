# office-buddy for Claude

**English** | [한국어](README.ko.md)

**Claude loses its connection? The panel turns into a rocket game.**
The rest of the time, it shows what Claude Code is doing as a character in a small office.

**[Play it in your browser](https://hunjii03-eng.github.io/office-buddy/)**, with nothing to install. On a phone, you can add it to the home screen and play offline.

**Tried it? [Tell me what you think](https://github.com/hunjii03-eng/office-buddy/issues/new?title=Feedback%3A%20&body=Where%20did%20you%20try%20it%3F%20(Claude%20desktop%20app%20%2F%20terminal%20%2F%20browser%20demo%20%2F%20phone)%0A%0AWhat%20did%20you%20like%3F%0A%0AWhat%20was%20confusing%2C%20annoying%20or%20broken%3F%0A).** One line is enough, even "it didn't work for me". You need a GitHub account to post.

<a href="https://hunjii03-eng.github.io/office-buddy/"><img src="docs/short-en.gif" width="400" alt="The office character is at work, the internet drops, and it flies a rocket to the sun"></a>

<sub>Shown with a sample task. The game part is sped up. <a href="docs/short-en.mp4">Video (10 seconds)</a></sub>

- **Offline:** the rocket game starts within about 20 seconds, and you are back in the office once the connection returns.
- **Working:** it walks to the bookshelf to search the web, to the cabinet to read files, to the workbench to edit them and to the server corner to run commands.
- **Waiting:** it tells you when Claude needs your answer, or when a task has taken more than a minute.
- **Done:** it hands you the answer as a report.
- **Nothing to do:** it looks around and stretches, and after about a minute it goes to bed in the corner. While it sleeps, a button in the panel opens the rocket game.
- **Status at a glance:** like a chat app, a dot beside the head and a label in the corner say Online (free or waiting for you), Busy (working), Away (asleep) or Offline (gone home, or no internet).

It needs no account of its own and no server. The scene is drawn inside Claude Code, in seven languages.

> **Where the pictures show:** the Claude desktop app draws the office and the game. In a terminal, the panel is text only and there is no game. VS Code has no game either, and neither VS Code nor the mobile app has been tested.

## Codex and Grok editions

The same office in a browser page, fed by hooks and a small local server. Needs Node.js 24 or newer.

- **[OpenAI Codex](https://github.com/hunjii03-eng/office-buddy/tree/main/codex):** tested with the real Codex CLI and a scripted stand-in for the model, not with a signed-in account.
- **[Grok Build](https://github.com/hunjii03-eng/office-buddy/tree/main/grok):** tested with simulated events only, not yet with a real Grok Build.

## A longer look

![The rocket game that appears when the connection drops, then the office character searching, editing a file, running a command and handing in a report](docs/demo.gif)

## Install

In the Claude desktop app, press **+** next to the prompt, choose **Plugins**, then **Add marketplace**, enter `hunjii03-eng/office-buddy` and press **Add plugin**.

Or type this in the Claude Code prompt:

```
/plugin install office-buddy --marketplace hunjii03-eng/office-buddy
```

If it asks `Add marketplace?`, press `y`. Press Enter to choose the scope. The same from a shell:

```bash
claude plugin install office-buddy --marketplace hunjii03-eng/office-buddy
```

The panel opens in the next session you start. If you don't see it, type `/office`. To try the game without unplugging anything, type `/office-demo offline`.

To remove it:

```bash
claude plugin uninstall office-buddy@office-buddy
```

<details>
<summary>Install from a folder or a zip file</summary>

Unzip it first, then run these with the full path of the folder that holds this README.

```bash
claude plugin marketplace add "<folder>"
```

```bash
claude plugin install office-buddy@office-buddy
```

</details>

## Good to know

- **There is a test ad slot, and you can turn it off.** It shows no real ads. Opening a report in the panel shows a 5-second placeholder first. Type `/office-plan paid` to turn it off: it costs nothing and is remembered. With the slot on, the panel opens up to 20 reports a day. Either way, answers still appear in the chat unless you turn on `hideAnswers`.
- **Network:** it sends an empty HEAD request to `https://api.anthropic.com` every 20 seconds to check the connection. It sends no conversation content.
- **Prompt:** it adds one short instruction to the system prompt so that Claude says what it is about to do. That line becomes the speech bubble, and it uses a few extra tokens.
- **Reduced motion:** the scene stays still when your system asks for reduced motion.
- **Translations** were made by Claude and have not been checked by native speakers.

## Commands

| Command | What it does |
|---|---|
| `/office` | Opens the panel |
| `/office-demo offline` | Previews the rocket game |
| `/office-demo home` | Previews the scene for running out of tokens |
| `/office-demo error` | Previews an error and its choices |
| `/office-demo clear` | Goes back to the office |
| `/office-plan paid` | Opens reports without the ad slot |
| `/office-plan free` | Opens reports after the ad slot |

In the game, click the hint below the panel, steer with `←` `→` and launch with the space bar. The buttons work too.

## Settings

| Setting | Default | What it does |
|---|---|---|
| `hideAnswers` | off | Hides the answer in the chat until you open its report in the panel |
| `language` | `auto` | `auto`, `ko`, `en`, `ja`, `zh`, `es`, `fr` or `de`. `auto` follows Claude Code, then your system |
| `topUpUrl` | Claude usage page | The page that the top-up choice opens |

The character wears a suit for Opus, a hoodie for Sonnet and plain clothes for other models.

## Tests

```bash
claude plugin test .
```

## Feedback

Any note helps, good or bad: [open a feedback issue](https://github.com/hunjii03-eng/office-buddy/issues/new?title=Feedback%3A%20&body=Where%20did%20you%20try%20it%3F%20(Claude%20desktop%20app%20%2F%20terminal%20%2F%20browser%20demo%20%2F%20phone)%0A%0AWhat%20did%20you%20like%3F%0A%0AWhat%20was%20confusing%2C%20annoying%20or%20broken%3F%0A). Bugs are easier to fix with where you used it (desktop app, terminal, browser demo or phone) and what you saw.

## License

MIT. See [LICENSE](LICENSE). This is an independent project, not made or endorsed by Anthropic, OpenAI or xAI.
