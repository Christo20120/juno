# Juno

A free, hands-free assistant for Windows. Say "Hey Juno" and what you want, and it works your PC for you: it looks at the screen, clicks, types and opens apps. It runs on your own copy of Claude Code.

![Juno after exporting a report as a PDF, with the steps it took](docs/juno.png)

> **Know what you are running.** Juno controls your real mouse and keyboard and sends screenshots of your main display to Claude. It can make mistakes. Start with **Ask first: Every step** (the default), close anything private, and read [Control](#control) and [Usage and privacy](#usage-and-privacy).

## What you need

- 64-bit Windows 10 or 11, a microphone for hands-free, and about 2 GB of free space.
- [Claude Code](https://code.claude.com/docs/en/setup), installed from Anthropic and signed in by you. Juno is free, but Claude Code needs a paid Claude plan or an API account.

Juno does not include Claude Code, change it or see your sign-in. Your use of Claude is under Anthropic's own terms. They treat apps like this differently from using Claude Code yourself, so [read them](https://code.claude.com/docs/en/legal-and-compliance) and decide for yourself. Juno is an independent project. It is not made, endorsed or supported by Anthropic.

## Install

1. Press **Code > Download ZIP** above, then right-click the ZIP and choose **Extract All**.
2. Open the folder and double-click **Install Juno.cmd**. Windows may warn you about a file from the internet. The script is plain text, so you can read it first.
3. Wait while it downloads about 700 MB. It checks the speech files against known fingerprints, copies Juno to `Juno` in your user folder, adds it to the Start menu and starts it with Windows.
4. If Juno asks, install Claude Code or press **Open**, sign in there with `/login`, close that window and press **Check again**.

Then say "Hey Juno", press Ctrl+Space or open it from the Start menu. You can drag it to the left or right corner. To try it without installing, use **Start Juno.cmd**.

**Update:** download it again and run **Install Juno.cmd**. Your settings stay.

**Remove:** right-click Juno's icon by the clock and choose **Quit**. Delete the `Juno` folder in your user folder, `%APPDATA%\juno`, and the Juno shortcuts in the Start menu and its Startup folder.

| Keys | What they do |
| --- | --- |
| Ctrl+Space | Show or hide Juno. Change it in settings. If another app has it, Juno uses Ctrl+Alt+D |
| Esc | Pause, while it is working. Press it again to stop |
| Ctrl+Alt+Y / Ctrl+Alt+N | Allow / refuse the step it is asking about |

Closing the pill keeps Juno running. To quit, right-click its icon by the clock and choose **Quit**. The same menu turns **Start with Windows** off.

## Hands-free

| Say | What happens |
| --- | --- |
| "Hey Juno, open Notepad" | Starts a task. You can also say "Hey Juno", wait for "Listening", then ask |
| "Stop" | Stops the task, or stops it talking |
| "Pause" / "Resume" | Holds, then continues |
| "Juno, use the other file" | Corrects it while it works |
| "Yes" / "No" | Answers an ordinary question about a step |
| "Allow it" | Needed for steps that are risky or hard to undo. "Yes" is not enough |
| "Never mind, Juno" | Hides it at any time, and stops what it is doing or saying. It keeps listening for "Hey Juno" |
| "Hey Juno, stop listening" | Turns hands-free off. Turn it on again in settings or the tray menu |

- While hands-free is on, the microphone stays on, including when the pill is hidden. Speech is turned into words on this PC. Audio is never saved or sent, and talk that does not start with the wake phrase is dropped. Requests go to Claude as text.
- It does not know whose voice it hears. Anyone in the room, or a video playing aloud, could say the wake phrase or "allow it". Turn hands-free off around other people or for sensitive work.
- If it misses you, open settings and press **Teach** next to **Your voice**, then say "Hey Juno" three times. It shows the words it hears, and remembers those words, not your voice.
- You can cut in while it talks: just start speaking (two words or more). A "yes" or "allow it" only counts once it has finished asking.
- It starts on the first part of a request while you are still talking ("open Notepad and write..."). Steps that can send, delete or change something wait until you finish.
- While it works on something you asked aloud, "no, the other one", "wait", "actually" or "instead" corrects it without the wake phrase. So could someone else in the room.
- Its voice is Kokoro and is made on this PC. If that cannot run, it uses the Windows voice.

## Control

- **Ask every step** (default): you approve each click and each bit of typing. Scrolling is not asked about.
- **Key steps only**: it asks before Enter, Delete, opening apps, and steps Claude marks as sending, buying, deleting or hard to undo. This relies partly on Claude's judgement.
- **Never**: it does everything without asking, including sending, deleting, buying and using terminals. Its mistakes, a misheard request, or a stranger's voice go straight through. It still refuses passwords, card numbers, money transfers and security windows, and Esc or "stop" still works.
- **Guide**: it points at things on screen and never clicks.

Moving the mouse yourself during a task pauses it until you choose Resume.

Except in Never mode, it always asks before using terminals, the Windows key or Alt+F4. It refuses to act in common password managers and Windows security windows.

## Usage and privacy

- **Fastest** uses lower thinking effort and shorter waits. It does not change what you are billed.
- The frosted glass uses a tiny local picture of what is behind the pill. It is never saved or sent.
- Requests count against your Claude plan's limits. Screenshots make each step heavier than a chat message, so Sonnet is the default model.
- Juno uses your Claude plan and ignores API keys, so nothing is billed by surprise. To use an API account, turn on **Allow API billing** in settings. That costs money per use.
- If you turned on paid usage credits in your Claude account, going past your plan limit can still spend those. Turn them off at claude.ai under Settings > Usage.
- In **Key steps** and **Never**, "open" plus the exact name of an app opens it at once, without Claude or a question.
- Screenshots of the whole main display go to Claude with each new request and while a task runs. Close anything private first. Juno does not save screenshots or conversations to disk, and has no accounts, tracking or servers of its own. What Claude keeps is set by your Claude account.

## Limits

- It works on the main display only, and cannot control apps running as administrator.
- It sees still screenshots after each step, not live video. Speech is English (and Chinese), and may be misheard.

## Working on it

Run **Start Juno.cmd** once to get everything, then:

- `npm run test:quick` checks the listening, the rules and the voice. It never opens your microphone or moves the mouse.
- `npm run test:looks` draws every state to `test\looks`.
- `npm test` runs Juno against a practice window. The mouse moves by itself for about 30 seconds. It uses none of your Claude plan.

## Licence

[MIT](LICENSE). The parts it downloads have their own licences, listed in [THIRD-PARTY.md](THIRD-PARTY.md).
