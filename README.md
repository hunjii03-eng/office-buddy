# office-buddy for Claude

Claude Code가 지금 무엇을 하는지 작은 사무실의 캐릭터로 보여 주는 패널입니다.
파일을 읽으면 자료실로, 명령을 실행하면 서버실로 걸어가고, 답변이 끝나면 보고서를 들고 옵니다.
인터넷이 끊기면 우주선 게임으로 바뀌고, 작업이 1분을 넘으면 "잠시만 더 기다려주세요"라고 알려 줍니다.

A side panel for Claude Code that shows Claude's work as a character in a small office. It walks to the archive to read files and to the server room to run commands, and it hands in the answer as a report. When the internet drops, the panel turns into a rocket game.

## 설치

Claude Code 입력창에서 실행합니다.

```
/plugin install office-buddy --marketplace hunjii03-eng/office-buddy
```

`Add marketplace?`가 나오면 `y`를 누르고, 설치 범위는 Enter로 고릅니다. 터미널에서는 다음 명령도 같습니다.

```bash
claude plugin install office-buddy --marketplace hunjii03-eng/office-buddy
```

Claude 데스크톱 앱에서는 입력창 옆 **+**, **Plugins**, **Add marketplace**에 `hunjii03-eng/office-buddy`를 넣은 뒤 **Add plugin**을 누릅니다.

### 폴더나 압축 파일로 설치

이 폴더를 원하는 곳에 두고(압축 파일이면 먼저 풉니다) 터미널에서 실행합니다. `<폴더>`는 이 README가 있는 폴더의 전체 경로입니다.

```bash
claude plugin marketplace add "<폴더>"
```

```bash
claude plugin install office-buddy@office-buddy
```

Claude 데스크톱 앱에서는 입력창 옆 **+**, **Plugins**, **Add marketplace**에 폴더 경로를 넣은 뒤 **Add plugin**을 누릅니다.

설치한 뒤 시작한 세션부터 패널이 열립니다. 패널이 안 보이면 `/office`를 입력합니다. 지우려면 다음을 실행합니다.

```bash
claude plugin uninstall office-buddy@office-buddy
```

## 명령

| 명령 | 하는 일 |
|---|---|
| `/office` | 패널을 엽니다 |
| `/office-demo offline` | 우주선 게임을 미리 봅니다 |
| `/office-demo home` | 토큰이 떨어져 퇴근한 화면을 미리 봅니다 |
| `/office-demo error` | 오류 안내와 선택지를 미리 봅니다 |
| `/office-demo clear` | 사무실로 돌아옵니다 |
| `/office-plan paid` | 광고 없이 보고서를 엽니다 |
| `/office-plan free` | 광고 자리를 거쳐 보고서를 엽니다 |

게임은 패널 아래쪽 안내 문구를 클릭한 뒤 `←` `→`로 피하고 스페이스로 발사합니다. 버튼으로도 조종할 수 있습니다.

## 설정

플러그인 설정에서 바꿀 수 있습니다.

- `hideAnswers`: 기본값은 꺼짐이라 답변이 대화창에 그대로 나옵니다. 켜면 답변을 가려 두고, 패널에서 보고서를 열어야 볼 수 있습니다.
- `language`: `auto`, `ko`, `en`, `ja`, `zh`, `es`, `fr`, `de`. `auto`는 Claude Code의 언어 설정, 시스템 언어 순서로 따릅니다.
- `topUpUrl`: 토큰 충전 선택지가 여는 주소입니다.

## 알아 둘 점

- **광고는 시험용입니다.** 패널에서 보고서를 열 때 실제 광고 없이 5초짜리 자리 표시만 나옵니다. 하루 20번을 넘기면 무료 설정에서는 보고서가 열리지 않으니 `/office-plan paid`로 바꾸세요.
- **네트워크:** 인터넷 연결을 확인하려고 20초마다 `https://api.anthropic.com`에 내용 없는 HEAD 요청을 보냅니다. 대화 내용은 보내지 않습니다.
- **프롬프트:** 말풍선에 쓸 설명을 받으려고 시스템 프롬프트에 안내 한 문장을 더합니다.
- **움직임 줄이기:** 컴퓨터에서 움직임(애니메이션) 줄이기를 켜 두면 캐릭터가 걷거나 움직이지 않고 끝난 모습만 보여 줍니다. The scene stays still when your system asks for reduced motion.
- **복장:** Opus는 정장, Sonnet은 후드티, 그 밖의 모델은 기본 복장입니다.
- **번역:** 7개 언어 번역은 Claude가 했고 원어민 검수 전입니다.

## 테스트

```bash
claude plugin test .
```

## 라이선스

MIT. 자세한 내용은 [LICENSE](LICENSE)를 보세요.
