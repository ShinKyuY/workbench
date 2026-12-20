# workbench

Claude Code 커스텀 스킬 모음 플러그인.

## 포함 스킬

| 스킬 | 설명 |
|------|------|
| `handoff` | 다음 세션/에이전트가 cold start로 이어받을 수 있는 HANDOFF.md 생성 |
| `analyze-ml-repo` | ML/AI 모델 레포 구조 분석 (데이터 흐름, 텐서 형상, 학습 파이프라인) |
| `parquet-viewer` | Parquet 파일을 브라우저 테이블 뷰어로 탐색 |

## 포함 mod

| mod | 설명 |
|------|------|
| `towsoon-band` | Claude Code footer의 상태줄 옆에서 토끼 towsoon이 상황에 따라 움직이고 날씨를 한 줄로 보여줍니다. `/towsoon on\|off`로 켜고 끕니다. |

mod는 스킬 플러그인과 따로 설치합니다. 마켓플레이스를 추가한 뒤 `/plugin install towsoon-band@shinkyuy`를 실행합니다. 날씨는 `wttr.in`에서 가져옵니다. 애니메이션 구성은 Apache-2.0인 [openai/codex](https://github.com/openai/codex)의 pet 구현(`codex-rs/tui/src/pets`)을 옮긴 것입니다.

## 설치

```
/plugin marketplace add ShinKyuY/workbench
/plugin install workbench@shinkyuy
```

스킬은 자동으로 트리거되며, 직접 호출 시 네임스페이스가 붙습니다 (예: `/workbench:handoff`).

## 업데이트

```bash
claude plugin marketplace update shinkyuy
claude plugin update workbench@shinkyuy
```

업데이트 후 새로 시작하는 세션부터 적용됩니다.

## 전역 지침 (AGENTS.md / CLAUDE.md)

[`AGENTS.md`](./AGENTS.md)(Codex CLI 등 에이전트용 원본)와 [`CLAUDE.md`](./CLAUDE.md)(Claude Code용, `AGENTS.md`의 symlink)는
플러그인 설치와 **무관하게 동봉만** 된 파일입니다.
설치해도 자동 적용되지 않으며, 원하는 사람만 본인 전역 지침에 복사해서 사용하세요.

```bash
# 전체를 그대로 쓰려면 (기존 파일이 있다면 백업 후)
cp CLAUDE.md ~/.claude/CLAUDE.md
cp AGENTS.md ~/.codex/AGENTS.md
```

또는 필요한 섹션만 골라 붙여넣어도 됩니다.
