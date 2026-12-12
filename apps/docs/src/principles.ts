/* The six principles of docs/design-language.md, in its order (the earlier wins when two conflict; the last is a
   minimum that always holds), for the introduction. */
import type { Pair } from './i18n';

export const PRINCIPLES: { title: Pair; body: Pair }[] = [
  { title: { en: 'Satin glass', ko: '새틴 유리' }, body: { en: 'Not clear glass that bends light, but a textured translucency that scatters it evenly. Colours and shapes behind show through softly, never warped as by a lens.', ko: '빛을 굴절시키는 맑은 유리가 아니라, 빛을 고르게 흩뜨리는 결 있는 반투명. 뒤의 색과 형태가 부드럽게 비치되, 렌즈처럼 휘지 않습니다.' } },
  { title: { en: 'Two lights', ko: '두 개의 빛' }, body: { en: 'A fixed light from above gives form (a bright top edge, a shaded bottom edge, grooves and raised parts). A satin sheen that follows the mouse or pen brings it to life.', ko: '위에서 오는 고정된 빛이 형태를 만듭니다(밝은 윗변, 그늘진 아랫변, 홈과 볼록). 마우스·펜 포인터를 따르는 새틴 광택이 생기를 줍니다.' } },
  { title: { en: 'Surface tension', ko: '표면장력' }, body: { en: 'A selection stretches towards where it is going, like a drop of water, and clings once it arrives. It never leaves its own track, and the calmer the motion personality, the thicker it flows.', ko: '선택 표시는 물방울처럼 움직이는 쪽으로 늘어났다가 도착하면 달라붙습니다. 자기 레일을 벗어나지 않고, 모션 성격이 차분할수록 점성이 높습니다.' } },
  { title: { en: 'Feel under the finger', ko: '손끝의 감촉' }, body: { en: 'Everything you press sinks a little. With a mouse or pen, light also gathers where you press; with a finger, it only sinks. What you hold and what is selected is raised; the path it moves along is a groove.', ko: '눌리는 것은 모두 살짝 들어갑니다. 마우스·펜으로 누르면 그 자리에 빛이 모이고, 터치는 들어가기만 합니다. 잡는 것과 선택한 것은 볼록, 그것이 움직이는 길은 홈입니다.' } },
  { title: { en: 'Small, rare delights', ko: '작고 드문 기쁨' }, body: { en: 'One noticeable movement per action. Actions you repeat (scrolling, typing) get no effects.', ko: '한 번의 조작에 눈에 띄는 움직임은 하나. 반복하는 조작(스크롤, 입력)에는 효과를 얹지 않습니다.' } },
  { title: { en: 'Smooth for everyone', ko: '누구에게나 매끄럽게' }, body: { en: 'High contrast turns depth into outlines, Reduce transparency into a textured opaque panel, Reduce motion into short movement that never overshoots. Keyboard focus is always visible, and 60 fps holds.', ko: '고대비에서는 윤곽선으로, 투명도 줄이기에서는 결 있는 불투명 판으로, 동작 줄이기에서는 짧고 넘치지 않는 움직임으로 바뀝니다. 키보드 포커스는 언제나 보이고, 60fps를 지킵니다.' } },
];
