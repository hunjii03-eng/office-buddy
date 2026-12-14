# office-buddy for Grok

A browser page that shows Grok Build's work as a character in a small office. Hooks forward Grok's events to a local server on `127.0.0.1:4590`, which draws the scene.

> Status: built against the public Grok Build source (as of 2026-09-29) and tested with simulated events. It has not been run with a real Grok Build yet.

Needs Node.js 24 or newer with `node` on PATH, and Grok Build.

```bash
node install.mjs
```

```bash
node server.mjs
```

Open the `http://127.0.0.1:4590/?t=...` address it prints, then use Grok as usual. To remove the hooks, run `node install.mjs --uninstall`. The `t=` value lets anyone holding it read your prompts and file names, so do not share it.

Grok Build의 작업 상황을 브라우저 속 사무실 캐릭터로 보여 줍니다.
Grok의 명령 훅이 이벤트를 `forward.mjs`로 넘기면, 로컬 서버가 장면을 그려 브라우저로 보냅니다.

> 상태: Grok 공개 소스(2026-09-29 기준)와 대조해 만들었고, 실제 Grok에서 돌려 본 적은 아직 없습니다.

## 설치

Node.js 24 이상과 [Grok Build](https://docs.x.ai/build/overview)가 필요합니다. `node`가 PATH에 있어야 합니다.

```powershell
node install.mjs
```

`~/.grok/hooks/office-buddy.json`이 만들어집니다. 폴더를 옮기면 다시 실행하세요.
Grok을 실행한 뒤 `/hooks`에서 훅이 보이는지 확인할 수 있습니다.

지우려면 다음을 실행합니다.

```powershell
node install.mjs --uninstall
```

## 실행

```powershell
node server.mjs
```

화면에 나온 `http://127.0.0.1:4590/?t=...` 주소를 브라우저로 연 뒤 Grok을 평소처럼 쓰면 됩니다.
서버가 꺼져 있어도 Grok 작업은 막히지 않고 화면에 오류도 뜨지 않습니다.

## 테스트

```powershell
node --test reducer.test.mjs server.test.mjs
```

테스트는 포트 4590을 쓰므로 서버를 끈 뒤 실행하세요.

## 언어

화면 문구는 보는 사람의 **브라우저 언어**를 자동으로 따릅니다. 설치와 서버 안내는 **시스템 언어**를 따릅니다.
지원 언어는 한국어, English, 日本語, 简体中文, Español, Français, Deutsch이고, 그 밖의 언어는 영어로 나옵니다.
파일 이름과 사용자가 입력한 요청은 번역하지 않습니다. 번역은 `i18n.ts`의 표에 있습니다.

The UI follows your browser language. Installer and server messages follow your system language. Unsupported languages fall back to English.

## 알아 둘 점

- 주소의 `t=` 값은 입력한 요청 문구와 파일 이름을 볼 수 있는 열쇠입니다. 다른 사람에게 공유하지 마세요. 값은 `~/.office-buddy-grok/token`에 있고, 지우면 다음 실행 때 새로 만들어집니다.
- 이벤트마다 Node를 실행하므로 도구 호출당 시작과 끝 두 번의 지연이 생깁니다. 작성 PC에서 한 번에 약 0.4초였습니다.
- 폴더 경로에 공백이나 특수문자가 없어야 셸을 거치지 않습니다. 경로에 공백이 있으면 PowerShell을 거쳐 작성 PC 기준 이벤트당 3초 이상 걸릴 수 있습니다.
- **움직임 줄이기:** 컴퓨터에서 움직임(애니메이션) 줄이기를 켜 두면 캐릭터가 걷거나 움직이지 않고 끝난 모습만 보여 줍니다. The scene stays still when your system asks for reduced motion.
- **할 일이 없으면:** 좌우를 둘러보고 기지개를 켜다가, 1분쯤 뒤 구석 침대에 가서 잡니다. 자는 동안 페이지의 버튼을 누르면 브라우저에서 우주선 게임을 할 수 있고, 새 요청이 오면 게임이 닫힙니다.
- **상태 표시:** 메신저처럼 머리 옆의 점과 오른쪽 위 이름표로 온라인(쉬거나 답을 기다림), 작업 중, 자리 비움(자는 중), 오프라인(세션이 끝났거나 서버와 끊김)을 보여 줍니다.
- `scene.ts`, `i18n.ts`, `game.ts`, `game-scene.ts`는 Claude Code용 office-buddy에서 복사한 코드입니다. 원본을 고쳐도 자동으로 따라오지 않습니다.
- 도구 이름은 Grok 소스의 공식 대응표를 따릅니다. 표에 없는 도구는 "○○ 도구를 쓰고 있어요"로 자료실에 표시됩니다.
- 여러 Grok 세션을 쓰면 가장 최근에 요청을 받은 세션만 보여 줍니다.
- 작업 중간의 설명 문장은 훅으로 오지 않아서, 말풍선에는 작업 대상과 마지막 답변의 앞부분만 나옵니다.
