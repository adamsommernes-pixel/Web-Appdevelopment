# Instruksjoner for Claude og andre AI-assistenter / Instructions for Claude and other AI assistants

**Viktigst / Most important:**
- **Aldri commit, push eller endre filer direkte på main** (`claude/practical-babbage-919na2`), og aldri på `stable`. Det gjelder også «små» rettelser.
  **Never commit, push or edit files directly on main** (`claude/practical-babbage-919na2`), nor on `stable`, not even small fixes.
- Start alltid fra `developing`: lag en ny gren derfra, og åpne pull requests mot **`developing`**.
  Always start from `developing`: create a new branch from it and open pull requests against **`developing`**.
- Aldri flett inn (merge) en pull request uten at Adam har bedt om det i samtalen. Aldri flett `developing` inn i main uten at Adam uttrykkelig ber om det etter å ha testet.
  Never merge a pull request unless Adam asks for it in the conversation. Never merge `developing` into main unless Adam explicitly asks after testing.
- Er du på main når økta starter: bytt til en ny gren fra `developing` før du endrer noe.
  If the session starts on main, switch to a new branch from `developing` before changing anything.
- **Hver oppdatering som brukerne merker, skal ha nytt versjonsnummer og «Nytt i denne versjonen».** I samme pull request:
  øk `version` i `gym-logger/package.json` (og `package-lock.json`), og oppdater `gym-logger/public/whats-new.json`:
  ny `version` og `headline`, korte punkter på norsk og engelsk (`nb`/`en`, valgfritt `icon`), og flytt forrige versjon inn i `history`.
  Ny funksjon = ny minor-versjon (2.1.0 → 2.2.0); bare feilrettinger = patch (2.1.0 → 2.1.1).
  **Every user-visible update gets a new version number and a "What's new" entry** in the same pull request: bump `version`
  in `gym-logger/package.json` (and the lock file), and update `gym-logger/public/whats-new.json` (new version and headline,
  short `nb`/`en` points, previous version moved into `history`). New feature = minor bump; fixes only = patch bump.

**Les `docs/CLAUDE_CONTEXT.md` først**: prosjektet, eieren, Supabase, testene og åpne oppgaver. / **Read `docs/CLAUDE_CONTEXT.md` first**: the project, the owner, Supabase, tests and open items.

Resten av reglene for kode, database og personvern står i `CONTRIBUTING.md` og `gym-logger/README.md`.
The other rules for code, database and privacy are in `CONTRIBUTING.md` and `gym-logger/README.md`.

## Grener og regler / Branches and rules

> **Ingen endrer kode direkte på main. Aldri.** Main (`claude/practical-babbage-919na2`) er det som er live på repgrade.app, og får bare endringer ved at Adam fletter inn en testet pull request fra `developing`.
> **Nobody changes code directly on main. Ever.** Main is what is live on repgrade.app and only changes when Adam merges a tested pull request from `developing`.

| Gren / Branch | Hva / What | Hvem / Who |
|---|---|---|
| `developing` | Alt arbeid havner her først, via pull requests. / All work lands here first, via pull requests. | Alle sender PR hit; bare Adam fletter inn. / Everyone opens PRs here; only Adam merges. |
| `claude/practical-babbage-919na2` (main) | Live versjon. Publiseres automatisk. / The live version; deploys automatically. | Bare Adam, bare ved å flette `developing` → main etter testing. / Only Adam, only by merging `developing` → main after testing. |
| `stable` | Fryst kopi av en versjon som virker, til nødstilfeller. / Frozen copy of a working version, for emergencies. | Røres ikke. / Do not touch. |

Slik jobber du / How to work:
1. Lag en egen gren fra `developing` (eller en fork). / Make your own branch from `developing` (or a fork).
2. Gjør endringen og kjør testene (se `CONTRIBUTING.md`). / Make the change and run the tests.
3. Åpne en pull request mot **`developing`**. Aldri mot main. / Open a pull request against **`developing`**, never main.
4. Adam tester `developing` og flytter den til main når den er klar. / Adam tests `developing` and moves it to main when ready.
