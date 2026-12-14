# Agent skills used on this game

Copies of the third-party agent skills we drew on while building *Masr or Egypt?*, kept here so they're at hand for future work. Each folder holds the text of the skills (SKILL.md, references and small scripts) as they were at the commit noted in its `SOURCE.md`. Demo examples, images and the few GPL-licensed asset kits were left out. Everything kept is MIT-licensed; each folder has its own `LICENSE`.

These are reference material written by other people. They are not loaded automatically: Claude Code only picks up skills from `.claude/skills/`. To use one, ask for it by path (for example, "follow `.agent-skills/majidmanzarpour_threejs-game-skills/threejs-qa-release/SKILL.md`"). Or copy the skill folder into `.claude/skills/` if you want it available in every session. Some skills mention paid generation APIs (Tripo, ElevenLabs, Gemini); they need your own keys and were never used here.

| Folder | Source | What we used it for |
|---|---|---|
| `majidmanzarpour_threejs-game-skills` (10 skills) | [majidmanzarpour/threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills) | Release and UI checks: releasing touch controls on cancel and focus loss, recovering from a lost WebGL context |
| `scottstts_Threejs-Awesome-Graphics-Agent-Skills` (28) | [scottstts/Threejs-Awesome-Graphics-Agent-Skills](https://github.com/scottstts/Threejs-Awesome-Graphics-Agent-Skills) | Lighting, night brightness, reflections without flicker, visual validation |
| `mattstruble_skills` (8 of 67: the game ones) | [mattstruble/skills](https://github.com/mattstruble/skills) | Keeping the player readable at night, story consistency |
| `opusgamelabs_game-creator` (31) | [opusgamelabs/game-creator](https://github.com/opusgamelabs/game-creator) | Game review checklists, including phones |
| `Donchitos_Claude-Code-Game-Studios` (9 of 78: narrative, QA, polish, localization) | [Donchitos/Claude-Code-Game-Studios](https://github.com/Donchitos/Claude-Code-Game-Studios) | Narrative pass, consistency and playtest checks |
| `cloudai-x_threejs-skills` (13) | [cloudai-x/threejs-skills](https://github.com/cloudai-x/threejs-skills) | Three.js performance and rendering pass |
| `zebbern_claude-code-guide` (1: three-best-practices) | [zebbern/claude-code-guide](https://github.com/zebbern/claude-code-guide) | Three.js best practices during the engine upgrade |
| `secondsky_claude-skills` (1: threejs) | [secondsky/claude-skills](https://github.com/secondsky/claude-skills) | Three.js reference during the engine upgrade |

## Ideas from these skills not used yet

- **Hitstop on heavy crashes** (`majidmanzarpour…/threejs-gameplay-systems/references/game-feel.md`): freeze gameplay for 60–90 ms on a big hit while the camera keeps moving, to give crashes weight.
- **Reduced-motion setting** (same file): one switch that turns off camera shake and flashes. The game already has a camera-shake toggle that could grow into this.
- **Pitch and volume variation on repeated sounds** (same file), so horns and crashes don't sound identical each time.
