# office-buddy for Codex

A browser page that shows OpenAI Codex's work as a character in a small office. Codex hooks forward events to a local server on `127.0.0.1:4591`, which draws the scene. This is an independent project and is not made or endorsed by OpenAI.

> Status: run end to end on Windows, macOS and Linux with the real Codex CLI 0.172.0 and a scripted stand-in for the model. Not yet run with a signed-in account or in the Codex desktop app.

Needs Node.js 24 or newer with `node` on PATH, and Codex with hooks (on by default in 0.172.0).

```bash
node install.mjs
```

Open Codex, enter `/hooks`, review the 12 `office-buddy-codex-hook` entries and trust them. Codex does not run them until you do.

```bash
node server.mjs
```

Open the `http://127.0.0.1:4591/?t=...` address it prints, then use Codex as usual. To remove the hooks, run `node install.mjs --uninstall`. Anyone holding the `t=` value can read your prompts and file names, so do not share it.

With nothing to do, the character looks around and stretches, and after about a minute it goes to bed in the corner. While it sleeps, a button on the page opens a rocket game that runs in the browser.

**Status at a glance:** like a chat app, a dot beside the head and a label in the corner say Online (free or waiting for you), Busy (working), Away (asleep) or Offline (session ended, or the page lost the server).

## 한국어

Codex의 작업 상황을 브라우저 속 사무실 캐릭터로 보여 줍니다.

> 상태: Windows, macOS, Linux에서 실제 Codex CLI 0.172.0에 가짜 모델 서버를 붙여 처음부터 끝까지 돌려 봤습니다. 로그인한 계정과 Codex 데스크톱 앱에서는 아직 돌려 보지 않았습니다.

1. `node install.mjs`를 실행합니다. `~/.codex/hooks.json`(또는 `CODEX_HOME`)에 훅을 추가합니다. 다른 훅은 지우지 않고, 처음 설치할 때 원본을 `hooks.json.before-office-buddy`로 남깁니다.
2. Codex에서 `/hooks`를 열어 `office-buddy-codex-hook` 12개를 확인하고 신뢰합니다. 폴더를 옮기면 다시 설치하고 다시 신뢰해야 합니다.
3. `node server.mjs`를 실행하고, 나온 주소를 브라우저로 엽니다.
4. 지우려면 `node install.mjs --uninstall`을 실행합니다.

서버가 꺼져 있어도 Codex 작업은 막히지 않습니다.

### 무엇을 보여 주나

| Codex가 하는 일 | 캐릭터 | 알아내는 방법 |
|---|---|---|
| 파일 읽기, 검색(`cat`, `rg` 등) | 보관함 | 훅 |
| 웹 검색, `curl` | 책장 | 기록 파일, 훅 |
| 파일 수정(`apply_patch`) | 작업대 | 훅 |
| 그 밖의 명령 | 서버 | 훅 |
| 하위 에이전트에게 맡기기, 답 기다리기 | 회의 탁자 | 훅 |
| 승인 요청 | 책상에서 물음표 | 훅 |
| 답변 완료 | 보고서 제출 | 훅 |
| 사용량 한도 초과 | 퇴근 | 기록 파일 |
| 그 밖의 실패 | 책상에서 느낌표 | 기록 파일 |
| 거절된 도구 | 책상으로 돌아옴, 목록에 `✗` | 기록 파일 |
| 1분쯤 할 일이 없음 | 구석 침대에서 잠. 자는 동안 페이지의 버튼으로 우주선 게임 | 서버 |

말풍선에는 Codex가 사용자에게 쓴 중간 설명과 작업 대상을 씁니다. 모델의 내부 추론은 읽어서 보여 주지 않습니다.

### 알아 둘 점

- Codex 기록 파일(`transcript_path`)의 형식은 바뀔 수 있습니다. 읽지 못하면 훅만으로 계속 보여 줍니다.
- 이벤트마다 Node를 실행하므로 도구 호출마다 시작과 끝에 지연이 생깁니다. 작성 PC에서 한 번에 약 0.4~0.7초였습니다.
- 웹 검색은 끝난 뒤에야 알 수 있어서 조금 늦게 보입니다.
- `PostToolUse`에는 성공 여부가 없어서, 실패한 명령도 끝나면 `✓`로 표시됩니다. 거절되거나 중간에 멈춘 도구는 `✗`로 표시됩니다.
- 승인했다는 소식은 Codex가 훅으로도 기록으로도 알려 주지 않습니다. 그래서 끝날 때까지 "확인이 필요해요"가 남고, 8초 뒤 "승인했다면 지금 실행하고 있어요"를 덧붙입니다.
- 명령은 프로그램 이름과 하위 명령까지만 보여 줍니다. 검색어와 파일 이름, 요청 문구는 그대로 보입니다.
- **움직임 줄이기:** 컴퓨터에서 움직임(애니메이션) 줄이기를 켜 두면 캐릭터가 걷거나 움직이지 않고 끝난 모습만 보여 줍니다. The scene stays still when your system asks for reduced motion.
- 여러 세션을 쓰면 가장 최근에 요청을 받은 세션만 보여 줍니다.
- `t=` 값은 `~/.office-buddy-codex/token`에 있고, 지우면 다음 실행 때 새로 만들어집니다.

### 테스트

```bash
node --no-warnings --test office.test.mjs
```

포트 4591을 쓰므로 서버를 끈 뒤 실행하세요.
