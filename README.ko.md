<p align="center"><img src="assets/brand/satin-glass-256.png" width="96" height="96" alt=""></p>

# Satin Glass

[English](README.md) · **한국어**

[![npm](https://img.shields.io/npm/v/@satin-glass/react?label=npm&color=5b5bd6)](https://www.npmjs.com/package/@satin-glass/react)
[![CI](https://github.com/webispy/satin-glass/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/webispy/satin-glass/actions/workflows/ci.yml)

Satin Glass는 TypeScript로 작성한 반투명 유리 질감의 React UI 라이브러리입니다. 버튼, 폼, 표, 차트와 AI 에이전트 대화 화면에 필요한 컴포넌트를 제공합니다.

**현재 단계: 알파.** 디자인과 API가 마이너 버전마다 바뀔 수 있고, 모든 변경은 메인테이너 한 명이 합니다. [이슈](https://github.com/webispy/satin-glass/issues)는 환영하지만 풀 리퀘스트는 아직 받지 않습니다. 지원 환경과 아직 테스트하지 않은 내용은 [프로젝트에 도입하기 전에](#프로젝트에-도입하기-전에)에 있습니다.

모든 컴포넌트는 [갤러리](https://webispy.github.io/satin-glass/gallery/?lang=ko)에서 직접 써 볼 수 있습니다.

<a href="https://webispy.github.io/satin-glass/gallery/?lang=ko">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/readme/preview-dark.jpg">
    <img src="assets/readme/preview.jpg" alt="보라색과 분홍색 배경 위에 놓인 반투명한 음악 플레이어, 거실 설정 패널, 탭 바">
  </picture>
</a>

**[갤러리에서 써 보기](https://webispy.github.io/satin-glass/gallery/?lang=ko)** · [시작하기](https://webispy.github.io/satin-glass/reference/?lang=ko#/guide/start) · [레퍼런스](https://webispy.github.io/satin-glass/reference/?lang=ko)

## 한눈에 보기

- **구성:** `MenuItem` 같은 하위 컴포넌트와 아이콘 14개를 포함해 컴포넌트가 150개가 넘습니다. 버튼, 폼 컨트롤, 오버레이 외에 날짜·시간 선택, 분할 뷰, 데이터 표, 차트, 트리 뷰, 변경 비교, 로그 뷰도 있습니다. 전체 목록은 [레퍼런스](https://webispy.github.io/satin-glass/reference/?lang=ko)에 있습니다.
- **스타일:** 일반 CSS 파일이며 CSS-in-JS 런타임이 없습니다. 색, 간격, 모서리 둥글기는 CSS 변수로 정합니다.
- **의존성:** `react`, `core`, `tokens`는 서로에게만 의존합니다. React와 React DOM은 peer dependency이고, `a2ui`에는 서드파티 peer dependency도 있습니다.
- **오른쪽에서 왼쪽(RTL):** 레이아웃과 컨트롤은 상속받은 쓰기 방향을 따릅니다. 코드, 변경 비교, 로그 뷰는 항상 왼쪽에서 오른쪽입니다.
- **아이콘:** 앱에서 쓰는 아이콘을 넣어 씁니다. 라이브러리에는 컴포넌트가 직접 그리는 14개만 들어 있습니다.
- **크기:** gzip 기준으로 React를 빼고 `ThemeProvider`와 `Button`이 JavaScript 약 18 kB, `DataTable` 단독으로는 70 kB 미만입니다. 전체 스타일시트는 minify와 gzip을 거치면 약 65 kB입니다. 다른 컴포넌트의 크기는 [번들 크기](docs/bundle-sizes.md)(영어)에 있습니다.

## 움직임

<table>
  <tr>
    <td width="50%">
      <picture>
        <source media="(prefers-reduced-motion: reduce)" srcset="assets/readme/wheel.jpg">
        <source media="(prefers-color-scheme: dark)" srcset="assets/readme/wheel-dark.webp">
        <img src="assets/readme/wheel.webp" alt="시간 선택의 시와 분 휠을 튕겨 돌리는 모습">
      </picture><br>
      시간 휠
    </td>
    <td width="50%">
      <picture>
        <source media="(prefers-reduced-motion: reduce)" srcset="assets/readme/tab.jpg">
        <source media="(prefers-color-scheme: dark)" srcset="assets/readme/tab-dark.webp">
        <img src="assets/readme/tab.webp" alt="탭 바의 선택 표시를 끌어 옮기는 모습">
      </picture><br>
      탭 바
    </td>
  </tr>
  <tr>
    <td width="50%">
      <picture>
        <source media="(prefers-reduced-motion: reduce)" srcset="assets/readme/controls.jpg">
        <source media="(prefers-color-scheme: dark)" srcset="assets/readme/controls-dark.webp">
        <img src="assets/readme/controls.webp" alt="세그먼트 컨트롤, 스위치, 슬라이더를 조작하는 모습">
      </picture><br>
      세그먼트 컨트롤, 스위치, 슬라이더
    </td>
    <td width="50%">
      <picture>
        <source media="(prefers-reduced-motion: reduce)" srcset="assets/readme/menu.jpg">
        <source media="(prefers-color-scheme: dark)" srcset="assets/readme/menu-dark.webp">
        <img src="assets/readme/menu.webp" alt="버튼에서 메뉴가 열리고 닫히는 모습">
      </picture><br>
      메뉴
    </td>
  </tr>
</table>

## 시작하기

```bash
npm i @satin-glass/react
```

```tsx
import '@satin-glass/react/styles.css';
import { ThemeProvider, createTheme, Button } from '@satin-glass/react';

export function App() {
  return (
    <ThemeProvider theme={createTheme({ mode: 'system', locale: 'ko-KR' })}>
      <Button variant="filled">계속</Button>
    </ThemeProvider>
  );
}
```

위 예제처럼 `locale`을 `'ko-KR'`로 설정하면 컴포넌트의 내장 문구가 한국어로 나오고, 날짜와 숫자도 한국어 형식을 따릅니다. 설정하지 않으면 영어로 나옵니다. 내장 문구는 영어와 한국어로 제공하고, 다른 언어는 테마에 번역을 직접 넣어 쓸 수 있습니다.

`mode`를 `'system'`으로 두면 시스템 설정에 맞춰 라이트와 다크 테마가 자동으로 바뀝니다. 두 테마 모두 고대비 모드가 있습니다. 컴포넌트는 동작 줄이기와 투명도 줄이기 설정을 따르고, 키보드로도 조작할 수 있습니다.

[시작하기](https://webispy.github.io/satin-glass/reference/?lang=ko#/guide/start)에서는 권장 글꼴인 Pretendard를 적용하고 필요한 카테고리의 CSS만 불러오는 방법을 설명합니다. 유틸리티 CSS 프레임워크와 함께 쓸 때 CSS 레이어를 설정하는 방법도 다룹니다.

## 프로젝트에 도입하기 전에

React 18(18.2 이상)이나 19가 필요합니다. 패키지는 ESM으로만 제공하며(CommonJS 빌드 없음) 번들러 사용을 전제로 합니다. 브라우저는 대략 Chrome·Edge 113, Safari 17.2, Firefox 121부터 지원합니다. `@satin-glass/react`는 서버에서도 렌더링할 수 있습니다.

아직 알파 단계(0.x)라 마이너 버전을 올릴 때도 API가 바뀔 수 있습니다. 어떤 API가 바뀌었고 기존 코드를 어떻게 고치면 되는지는 [변경 내역](CHANGELOG.md)(영어)에 정리해 둡니다.

실제 모바일 기기나 스크린 리더로는 아직 테스트하지 않았습니다.

패키지는 사용 데이터를 보내지 않고, 스스로 네트워크 요청을 하지도 않습니다. 컴포넌트는 넘겨받은 이미지와 미디어를 불러오고, `useImageTint`는 색을 읽을 이미지를 불러오며, 링크는 넘겨받은 주소를 엽니다. `a2ui`를 쓰려면 앱에 A2UI 패키지와 zod도 설치해야 합니다. 내장 아이콘은 이 프로젝트에서 직접 그렸고, 글꼴은 들어 있지 않습니다.

문서 사이트의 파일은 모두 사이트와 같은 출처(origin)에서 불러오며, 쿠키는 쓰지 않습니다. A2UI 예제에서는 설정을 켜면 다른 사이트의 미디어도 불러옵니다. 언어를 바꾸면 저장소를 쓸 수 있는 브라우저에서는 선택한 언어를 저장합니다.

### 지원 버전

"CI에서 테스트"는 그 버전에서 자동 테스트를 실행한다는 뜻이고, "예상"은 동작할 것으로 보지만 자동 테스트는 하지 않는다는 뜻입니다.

| | 버전 | 근거 |
|---|---|---|
| React | 19 | CI에서 테스트(19.3): 단위 테스트, 브라우저 테스트, Next.js 빌드 |
| | 18.3 | CI에서 테스트: `@satin-glass/react`의 단위 테스트만. React 19 전용 API를 쓰는 테스트는 제외 |
| | 18.2 | 예상: 타입 검사와 서버 렌더링을 직접 한 번 해 봄 |
| | 18.2와 18.3(`@satin-glass/a2ui`) | 예상: 테스트한 적 없음 |
| 데스크톱 브라우저 | 이 저장소에 고정된 Playwright 버전의 Chromium, Firefox, WebKit | CI에서 테스트: 브라우저 테스트에 영향을 주는 풀 리퀘스트에서는 Chromium, `main`에서는 셋 모두. 타이밍 검사는 빠지고, Linux에서 실패한 WebKit 모션 검사는 경고로만 표시. `main`이 바뀐 날의 macOS 야간 실행에서는 모션 검사도 실패로 처리 |
| | Chrome·Edge 113, Safari 17.2, Firefox 121 이상 | 예상: 스타일에 쓰는 CSS 기능을 기준으로 판단 |
| 모바일 브라우저 | iOS Safari 17.2, Android Chrome 113 이상 | 예상: 실제 기기 대신 데스크톱 빌드에서 터치를 에뮬레이션해 테스트 |
| Node(서버 렌더링) | 24 | CI에서 테스트 |
| | 18 이상 | 예상: `@satin-glass/react`를 18, 20, 22에서 직접 한 번 해 봄 |
| TypeScript | 5.9 | CI에서 테스트: 패키지와 문서 사이트의 타입 검사 |
| | 그 밖의 5.x | 예상: `@satin-glass/react`를 5.0.4, 5.4.5, 5.8.3에서 직접 한 번 해 봄 |

1.0 전에는 마이너 릴리스에서 최소 버전이 올라갈 수 있습니다. 그럴 때는 변경 내역의 Breaking changes에 적습니다.

## 패키지

React 앱이라면 `@satin-glass/react`만 설치하면 됩니다. `core`와 `tokens`도 함께 설치됩니다. 패키지별 README는 영어로 되어 있습니다.

| 패키지 | 용도 |
|---|---|
| [`@satin-glass/react`](packages/react) | React 컴포넌트와 훅 |
| [`@satin-glass/core`](packages/core) | React 없이도 쓸 수 있는 스타일과 동작 |
| [`@satin-glass/tokens`](packages/tokens) | 디자인 토큰 |
| [`@satin-glass/a2ui`](packages/a2ui) (실험 단계) | 에이전트가 A2UI로 정의한 화면을 그리는 렌더러 |

## 참여하기

버그 신고와 제안은 [이슈](https://github.com/webispy/satin-glass/issues)로 남겨 주세요. 알파 단계에서는 풀 리퀘스트를 받지 않습니다. 보안 문제는 [보안 정책](SECURITY.md)(영어)에 따라 비공개로 신고해 주세요.

개발 환경과 테스트 방법은 [CONTRIBUTING.md](CONTRIBUTING.md)(영어)에, 디자인 원칙은 [디자인 언어](docs/design-language.md)(한국어, 영어 요약 포함)에 있습니다.

## 라이선스

라이선스는 [Apache License 2.0](LICENSE)(영어)입니다. 이 라이선스는 통상적인 출처 표시와 [NOTICE](NOTICE)(영어) 내용 전재를 넘어서까지 "Satin Glass"라는 이름을 쓸 권한을 주지는 않습니다(6조). Satin Glass로 만들었다고 적는 것은 얼마든지 괜찮습니다. 다만 포크나 제품에는 다른 이름을 붙여 주시기를 부탁드립니다.

문서 사이트에 포함된 서드파티 저작물과 라이선스는 [목록](https://webispy.github.io/satin-glass/third-party-licences.txt)(영어)에 있습니다.
