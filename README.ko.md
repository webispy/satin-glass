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

위 예제처럼 `locale`을 `'ko-KR'`로 설정하면 컴포넌트에 내장된 문구가 한국어로 나옵니다. 한국어와 영어는 기본으로 지원하고, 다른 언어는 테마에 번역을 직접 넣어 쓸 수 있습니다.

`mode`를 `'system'`으로 두면 시스템 설정에 맞춰 라이트와 다크 테마가 자동으로 바뀝니다. 두 테마 모두 고대비 모드가 있습니다. 컴포넌트는 동작 줄이기와 투명도 줄이기 설정을 따르고, 키보드로도 조작할 수 있습니다.

[시작하기](https://webispy.github.io/satin-glass/reference/?lang=ko#/guide/start)에서는 권장 글꼴인 Pretendard를 적용하고 필요한 카테고리의 CSS만 불러오는 방법을 설명합니다. 유틸리티 CSS 프레임워크와 함께 쓸 때 CSS 레이어를 설정하는 방법도 다룹니다.

## 프로젝트에 도입하기 전에

React 18(18.2 이상)이나 19가 필요합니다. 패키지는 ESM으로만 제공하며(CommonJS 빌드 없음) 번들러 사용을 전제로 합니다. 브라우저는 대략 Chrome·Edge 113, Safari 17.2, Firefox 121부터 지원합니다. `@satin-glass/react`는 서버에서도 렌더링할 수 있습니다.

아직 알파 단계(0.x)라 마이너 버전을 올릴 때도 API가 바뀔 수 있습니다. 어떤 API가 바뀌었고 기존 코드를 어떻게 고치면 되는지는 [변경 내역](CHANGELOG.md)에 정리해 둡니다.

실제 모바일 기기나 스크린 리더로는 아직 테스트하지 않았습니다.

## 패키지

React 앱이라면 `@satin-glass/react`만 설치하면 됩니다. `core`와 `tokens`도 함께 설치됩니다.

| 패키지 | 용도 |
|---|---|
| [`@satin-glass/react`](packages/react) | React 컴포넌트와 훅 |
| [`@satin-glass/core`](packages/core) | React 없이도 쓸 수 있는 스타일과 동작 |
| [`@satin-glass/tokens`](packages/tokens) | 디자인 토큰 |
| [`@satin-glass/a2ui`](packages/a2ui) (실험 단계) | 에이전트가 A2UI로 정의한 화면을 그리는 렌더러 |

## 참여하기

버그 신고와 제안은 [이슈](https://github.com/webispy/satin-glass/issues)로 남겨 주세요. 알파 단계에서는 풀 리퀘스트를 받지 않습니다. 보안 문제는 [비공개로 신고해 주세요](SECURITY.md).

개발 환경과 테스트 방법은 [CONTRIBUTING.md](CONTRIBUTING.md)에, 디자인 원칙은 [디자인 언어](docs/design-language.md)에 있습니다.

[Apache License 2.0](LICENSE)
