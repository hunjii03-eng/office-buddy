# office-buddy for Claude

[English](README.md) | **한국어**

**인터넷이 끊기면 패널이 우주선 게임으로 바뀝니다.**
평소에는 Claude Code가 지금 무엇을 하는지 작은 사무실의 캐릭터로 보여 줍니다.

**[브라우저에서 바로 해 보기](https://hunjii03-eng.github.io/office-buddy/?lang=ko)** (설치 없음). 휴대폰에서는 홈 화면에 추가해 인터넷 없이도 할 수 있습니다.

**써 보셨나요? [의견 남기기](https://github.com/hunjii03-eng/office-buddy/issues/new?title=%EC%9D%98%EA%B2%AC%3A%20&body=%EC%96%B4%EB%94%94%EC%84%9C%20%EC%8D%A8%20%EB%B4%A4%EB%82%98%EC%9A%94%3F%20(Claude%20%EB%8D%B0%EC%8A%A4%ED%81%AC%ED%86%B1%20%EC%95%B1%20%2F%20%ED%84%B0%EB%AF%B8%EB%84%90%20%2F%20%EB%B8%8C%EB%9D%BC%EC%9A%B0%EC%A0%80%20%EC%B2%B4%ED%97%98%ED%8C%90%20%2F%20%ED%9C%B4%EB%8C%80%ED%8F%B0)%0A%0A%EC%A2%8B%EC%95%98%EB%8D%98%20%EC%A0%90%3A%0A%0A%ED%97%B7%EA%B0%88%EB%A0%B8%EA%B1%B0%EB%82%98%20%EB%B6%88%ED%8E%B8%ED%96%88%EA%B1%B0%EB%82%98%20%EC%95%88%20%EB%90%9C%20%EC%A0%90%3A%0A).** "안 되더라" 한 줄도 큰 도움이 됩니다. 글을 남기려면 GitHub 계정이 필요합니다.

<a href="https://hunjii03-eng.github.io/office-buddy/?lang=ko"><img src="docs/short-ko.gif" width="400" alt="사무실 캐릭터가 일하다가 인터넷이 끊기자 로켓을 타고 태양까지 간다"></a>

<sub>예시 작업으로 만든 화면이고, 게임 장면은 빠르게 돌린 것입니다. <a href="docs/short-ko.mp4">영상 (10초)</a></sub>

- **끊기면:** 20초 안팎에 우주선 게임이 시작되고, 연결이 돌아오면 사무실로 돌아옵니다.
- **일하는 동안:** 검색은 책장, 파일 읽기는 자료실, 수정은 작업대, 명령 실행은 서버실로 걸어갑니다.
- **기다릴 때:** 답이 필요하거나 작업이 1분을 넘으면 알려 줍니다.
- **끝나면:** 답변을 보고서로 들고 옵니다.
- **할 일이 없으면:** 좌우를 둘러보고 기지개를 켜다가, 1분쯤 뒤 구석 침대에 가서 잡니다. 자는 동안 패널의 버튼을 누르면 우주선 게임을 할 수 있습니다.
- **상태 표시:** 메신저처럼 머리 옆의 점과 오른쪽 위 이름표로 온라인(쉬거나 답을 기다림), 작업 중, 자리 비움(자는 중), 오프라인(퇴근했거나 인터넷이 끊김)을 보여 줍니다.

> **그림이 나오는 곳:** 사무실과 게임 그림은 Claude 데스크톱 앱에서 나옵니다. 터미널에서는 글로만 보이고 게임은 없습니다. VS Code에도 게임은 없으며, VS Code와 모바일 앱에서는 시험하지 않았습니다.

## Codex, Grok 버전

같은 사무실을 브라우저 페이지로 보여 줍니다. 훅과 작은 로컬 서버를 쓰고, Node.js 24 이상이 필요합니다.

- **[OpenAI Codex](https://github.com/hunjii03-eng/office-buddy/tree/main/codex):** 실제 Codex CLI에 가짜 모델을 붙여 시험했고, 로그인한 계정으로는 아직 시험하지 않았습니다.
- **[Grok Build](https://github.com/hunjii03-eng/office-buddy/tree/main/grok):** 흉내 낸 이벤트로만 시험했고, 실제 Grok Build에서는 아직 돌려 보지 않았습니다.

## 조금 더 길게 보기

![연결이 끊기면 나오는 우주선 게임, 그리고 검색하고 파일을 고치고 명령을 실행한 뒤 보고서를 내는 사무실 캐릭터](docs/demo.gif)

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

- **시험용 광고 자리가 있고, 끌 수 있습니다.** 실제 광고는 나오지 않습니다. 패널에서 보고서를 열 때 5초짜리 자리 표시가 먼저 나옵니다. `/office-plan paid`를 입력하면 돈을 내지 않고 끌 수 있고, 다음에도 유지됩니다. 켜 둔 상태에서는 패널에서 하루 20번까지 보고서를 엽니다. 어느 쪽이든 `hideAnswers`를 켜지 않으면 답변은 대화창에 그대로 나옵니다.
- **네트워크:** 인터넷 연결을 확인하려고 20초마다 `https://api.anthropic.com`에 내용 없는 HEAD 요청을 보냅니다. 대화 내용은 보내지 않습니다.
- **프롬프트:** 말풍선에 쓸 설명을 받으려고 시스템 프롬프트에 짧은 안내를 더합니다. 그만큼 토큰을 조금 더 씁니다.
- **움직임 줄이기:** 컴퓨터에서 움직임(애니메이션) 줄이기를 켜 두면 캐릭터가 걷거나 움직이지 않고 끝난 모습만 보여 줍니다.
- **복장:** Opus는 정장, Sonnet은 후드티, 그 밖의 모델은 기본 복장입니다.
- **번역:** 7개 언어 번역은 Claude가 했고 원어민 검수 전입니다.

## 테스트

```bash
claude plugin test .
```

## 의견

좋은 점이든 불편한 점이든 [의견을 남겨 주세요](https://github.com/hunjii03-eng/office-buddy/issues/new?title=%EC%9D%98%EA%B2%AC%3A%20&body=%EC%96%B4%EB%94%94%EC%84%9C%20%EC%8D%A8%20%EB%B4%A4%EB%82%98%EC%9A%94%3F%20(Claude%20%EB%8D%B0%EC%8A%A4%ED%81%AC%ED%86%B1%20%EC%95%B1%20%2F%20%ED%84%B0%EB%AF%B8%EB%84%90%20%2F%20%EB%B8%8C%EB%9D%BC%EC%9A%B0%EC%A0%80%20%EC%B2%B4%ED%97%98%ED%8C%90%20%2F%20%ED%9C%B4%EB%8C%80%ED%8F%B0)%0A%0A%EC%A2%8B%EC%95%98%EB%8D%98%20%EC%A0%90%3A%0A%0A%ED%97%B7%EA%B0%88%EB%A0%B8%EA%B1%B0%EB%82%98%20%EB%B6%88%ED%8E%B8%ED%96%88%EA%B1%B0%EB%82%98%20%EC%95%88%20%EB%90%9C%20%EC%A0%90%3A%0A). 오류라면 어디서 썼는지(데스크톱 앱, 터미널, 브라우저 체험판, 휴대폰)와 무엇이 보였는지 적어 주시면 고치기 쉽습니다.

## 라이선스

MIT. 자세한 내용은 [LICENSE](LICENSE)를 보세요.
