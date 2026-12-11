# 동탄 원정대

다민, 소민, 윤재가 산속의 등불을 찾아가는 모바일 웹 턴제 전략RPG이다.

## 캐릭터와 스킬

| 캐릭터 | 역할 | 체력 | 공격 | 방어 | 이동 | 기본 공격 | 전용 스킬 |
| --- | --- | ---: | ---: | ---: | ---: | --- | --- |
| 다민 | 궁수 | 28 | 6 | 2 | 3칸 | 활 쏘기 · 3칸 | **별빛 화살** · 스테이지마다 3회. 3칸 안의 적 한 명에게 공격력 +4 |
| 소민 | 힐러 | 26 | 4 | 1 | 4칸 | 씨앗탄 · 2칸 | **이슬 치유** · 스테이지별 횟수 제한 없음. 3칸 안의 아군 한 명 또는 자신을 최대 10 회복 |
| 윤재 | 검사 | 34 | 7 | 3 | 3칸 | 검 휘두르기 · 1칸 | **도약 베기** · 스테이지마다 3회. 상하좌우 1칸의 적에게 뛰어들어 일반 정령에게 피해 24 |

거리와 인접은 가로·세로 칸으로 계산한다. 일반 공격은 공격력에서 대상의 방어력을 빼고 최소 1의 피해를 준다. 도약 베기의 피해는 방어력 1인 일반 정령에게 24, 방어력 2인 수문장에게 20이다. 전투 중에는 최종 피해 숫자가 표시된다. 도약 베기는 상하좌우로 1칸 떨어진 적에게만 사용할 수 있다. 윤재가 그쪽으로 짧게 뛰어 벤 뒤 원래 칸으로 돌아온다.

스킬은 한 턴에 한 번 사용할 수 있다. 소민의 스킬 버튼에는 ∞가 표시된다. 다민과 윤재의 남은 횟수는 적 턴이 끝나도 충전되지 않는다. 다음 스테이지를 시작하거나 같은 스테이지를 다시 시작하면 사용 횟수와 체력이 초기화된다.

## 세로 화면과 전투 조작

하단의 세 초상화 옆에서 HP와 행동 상태를 확인하고 아군을 고른다. 스테이지 목표와 턴 표시는 전장 위, 선택한 캐릭터의 정보와 행동 버튼은 전장 아래에 있다. 전장은 12×12 격자의 좌우 모서리를 덜어 앞뒤로 긴 형태로 만들었다. 스테이지마다 102개의 타일을 사용한다. 드래그로 살펴보고 아군·전체 버튼으로 시점을 바꿀 수 있다.

- **이동 1회, 기본 공격 1회, 스킬 1회**를 따로 쓴다. 이동이 끝나면 기본 공격이 남아 있고 범위 안에 적이 있을 때 가장 가까운 적을 자동 공격한다. 거리가 같으면 체력이 더 적은 적을 고른다.
- **수동 공격**으로는 제자리에서 대상을 직접 지정한다. 기본 공격을 먼저 쓴 턴에는 이동 후 두 번째 기본 공격이 나가지 않는다. 기본 공격 사거리는 전후좌우가 같고, 대각선은 가로와 세로를 합산한다.
- **기본 공격과 스킬을 모두 쓰거나 대기**하면 그 아군의 행동이 끝난다. 스킬 횟수를 다 쓴 아군은 기본 공격 후 행동이 끝난다. **턴 넘기기**는 남은 아군 행동을 건너뛴다.
- 나무가 몬스터나 아군과 겹치면 반투명해진다. 물은 깊이와 관계없이 이동이 막힌다. 스테이지2는 두 나무다리로 건넌다.

## 인트로와 스테이지

게임을 열고 인트로에서 **원정 시작**을 누르면 스테이지1을 시작한다. 각 스테이지를 클리어해야 다음 스테이지가 열린다. 최종 클리어 후 **원정 다시 시작**을 누르면 인트로와 스테이지1부터 다시 진행한다.

| 스테이지 | 몬스터 | 클리어 목표 |
| --- | ---: | --- |
| 스테이지1 | 5 | 숲 정령을 모두 물리치기 |
| 스테이지2 | 6 | 두 등불을 밝히거나 몬스터를 모두 물리치기 |
| 스테이지3 | 7 | 공격을 예고하는 그림자 수문장 물리치기 |
| 스테이지4 | 5 | 가시호저의 직선 관통, 돌진멧돼지의 직선 돌진을 피하고 전멸 |
| 스테이지5 | 6 | 거리사수의 거리 유지 사격, 올가미덩굴의 이동 봉인. 등불 둘 또는 전멸 |
| 스테이지6 | 4 | 청동 문지기 격파. 홀수 턴 직선 파열과 잔불 소환, 짝수 턴 두 칸 고리. 잔불은 예고 후 폭발, 석등은 맞닿으면 되치기 |

스테이지4~6의 적과 청동 문지기는 코드로 그린 별도 실루엣이다. 스테이지1~3의 정령·수문장 모양과 추적 공격은 그대로다. 화면의 스테이지 이름은 스테이지4, 스테이지5, 스테이지6만 표시한다. 위험한 칸은 붉은 빗금, 소환될 칸은 금색이다. 스테이지6을 클리어하면 원정 완료 문구가 나오고, **원정 다시 시작**으로 인트로와 스테이지1부터 다시 진행한다.

등불 도깨비의 체력은 18, 그림자 수문장의 체력은 72다. 원거리 몬스터는 아군이 6칸 안에 접근하면 전투에 합류한다. 그림자 수문장은 공격 직전에 현재 HP가 가장 적은 생존 아군을 골라 그 아군의 칸과 상하좌우를 공격한다. HP가 같으면 원정대 표시 순서대로 고른다. 이 수문장은 스테이지3에만 있다. 청동 문지기의 체력은 60이고, 추적 대신 예고된 파열·고리와 잔불 소환을 쓴다.

## 연출과 소리

별빛 화살은 발사점과 목표 지점을 금빛 궤적으로 잇고, 이슬 치유는 대상 위에 초록 십자와 실제 회복량을 띄운다. 도약 베기는 파란 궤적과 검기, 최종 피해 숫자로 구분한다. 스킬을 고르면 사거리 칸이 금빛·초록·보라로 표시되고, 실제 대상에는 별도 표식이 뜬다. 몬스터 밑에는 현재 HP와 최대 HP가 표시된다. 근접 몬스터는 몸을 웅크렸다 돌진하고, 원거리 몬스터는 투사체를 발사한다. 전장 스프라이트는 원정대 카드와 같은 얼굴 도트 이미지를 고해상도로 합성한다.

**원정 시작**을 누를 때 오디오가 켜진다. 이동·타격·스킬 효과음과 조용한 배경음악은 메뉴에서 각각 끌 수 있다. 소리와 음악은 Web Audio로 브라우저 안에서 합성한다.

## 실행과 시연

같은 폴더의 `index.html`을 브라우저에서 연다. 오른쪽 위 **메뉴**에서 현재 스테이지의 **이동 시연**과 **스킬 시연**을 실행할 수 있다. 치유와 도약 시연은 해당 효과를 보여주도록 아군 체력과 보스 위치를 잠시 바꾸고, 시연을 마치면 원래 진행으로 돌아온다.

PC에서는 방향키와 Enter로 칸을 고른다. M은 이동, A는 공격, Q는 스킬, W는 대기, T는 턴 넘기기, Esc는 대상 선택 취소다.

## 캐릭터 얼굴 도트

내장 ImageGen에 처음 첨부한 j.png, s.png, y.png를 각각 얼굴과 복장 참고로 넣었다. 결과물은 [다민](../assets/portrait-damin.png), [소민](../assets/portrait-somin.png), [윤재](../assets/portrait-yunjae.png)로 저장했다. 원정대 카드에는 전체 얼굴 도트를 보여주고, 전장에서는 걷거나 뛰는 몸통과 합성한다.

<details>
<summary>캐릭터별 생성 프롬프트</summary>

### 다민

Use case: stylized-concept. Original transparent character portrait sprite for a family-friendly 2D tactical game. Use the attached photo collage only as the same person's facial and outfit reference. Preserve the child’s youthful facial proportions and warm open smile from the prominent left photo, brown almond eyes, long straight near-black hair and center part. Burgundy crossover top with a small ochre shoulder accent. Single square chibi 16-bit pixel-art avatar, head and tops of shoulders only, facing three-quarters slightly to the viewer’s right. Center the entire hair and head with 8 percent padding above and on either side; fill the frame with the head, keeping shoulders in the bottom 18 percent. Authentic crisp hand-pixeled blocks like a 48x48 raster enlarged with nearest neighbor, compact limited palette, readable facial features, bold outer contour, concise warm highlights. Recognizable likeness through expression, eyes, cheeks, hairline and face shape. Authentic pixel art, no photorealistic parts, no typography, no panels, no borders, no rounded backdrop, no duplicate heads. Full alpha outside the silhouette.

### 소민

Use case: stylized-concept. Original transparent character portrait sprite for a family-friendly 2D tactical game. Use the attached photo collage only as the same person's facial and outfit reference. Preserve the child’s youthful facial proportions and cheerful closed-eye smile, slightly tilted head, tied-back dark hair and loose forelocks from the prominent left photo. Brown hood with two small rounded cream deer ears as shown in the full-body reference and cream collar. Single square chibi 16-bit pixel-art avatar, head and tops of shoulders only, facing three-quarters slightly to the viewer’s right. Center the entire hair and head with 8 percent padding above and on either side; fill the frame with the head, keeping shoulders in the bottom 18 percent. Authentic crisp hand-pixeled blocks like a 48x48 raster enlarged with nearest neighbor, compact limited palette, readable facial features, bold outer contour, concise warm highlights. Recognizable likeness through expression, eyes, cheeks, hairline and face shape. Authentic pixel art, no photorealistic parts, no typography, no panels, no borders, no rounded backdrop, no duplicate heads. Full alpha outside the silhouette.

### 윤재

Use case: stylized-concept. Original transparent character portrait sprite for a family-friendly 2D tactical game. Use the attached photo collage only as the same person's facial and outfit reference. Preserve the child’s youthful facial proportions and calm alert expression from the prominent left photo, short straight dark fringe cut, rounded cheeks and dark eyes. Dark navy crossover top with beige collar. Single square chibi 16-bit pixel-art avatar, head and tops of shoulders only, facing three-quarters slightly to the viewer’s right. Center the entire hair and head with 8 percent padding above and on either side; fill the frame with the head, keeping shoulders in the bottom 18 percent. Authentic crisp hand-pixeled blocks like a 48x48 raster enlarged with nearest neighbor, compact limited palette, readable facial features, bold outer contour, concise warm highlights. Recognizable likeness through expression, eyes, cheeks, hairline and face shape. Authentic pixel art, no photorealistic parts, no typography, no panels, no borders, no rounded backdrop, no duplicate heads. Full alpha outside the silhouette.

</details>


### 전장용 전신 도트

기존 얼굴 도트를 참고해 내장 ImageGen으로 전신 전투 스프라이트를 새로 만들었다. 인트로와 전장에서 같은 세 그림을 사용한다. 얼굴 원본을 같은 비율로 그린 뒤 몸 길이를 줄여, 화면에서 머리와 몸이 같은 높이가 되게 합성한다. 평상시 걷거나 설 때 발과 그림자가 타일에 닿는다. [다민 전신](../assets/sprite-damin.png) · [소민 전신](../assets/sprite-somin.png) · [윤재 전신](../assets/sprite-yunjae.png)

<details>
<summary>전신 스프라이트 생성 프롬프트</summary>

#### 다민

Use case: stylized-concept. Create ONE original full-body standing battle sprite for a family-friendly 2D tactics game, with a fully transparent background. The attached pixel-art portrait is the character likeness, expression and costume reference. The smiling young archer from the portrait, long straight dark hair, burgundy crossover top, small ochre shoulder panels, cream sash, dark brown loose pants and soft boots. Hold a modest wooden short bow diagonally across the lower torso, bow visible beside one arm, with relaxed confident stance. Balanced chibi game-sprite proportions, roughly 2.9 heads high with large expressive eyes, complete visible boots and equipment, three-quarter pose facing slightly right, front and side of outfit readable. Side pieces stay within the sprite. Preserve the portrait's likeness and costume accents while drawing head and body as a single cohesive illustration. Crisp authentic 16-bit hand-placed square pixel clusters on a consistent approximately 96×128 native raster grid, bounded palette, dark pixel outline, distinct highlights and shadows, readable at a height of 65 CSS pixels. Keep the head a sensible 33 to 39 percent of the character height. Tall central figure with transparent padding, full alpha outside silhouette. No cast shadow below feet, no pedestal, no sky or background pixels, no text, no cards, no labels, no floating duplicate parts, no other figures.

#### 소민

Use case: stylized-concept. Create ONE original full-body standing battle sprite for a family-friendly 2D tactics game, with a fully transparent background. The attached pixel-art portrait is the character likeness, expression and costume reference. The cheerful young healer from the portrait, keep her distinctive closed-eye smile and head tilt. Soft brown hood with two small rounded cream deer ears, brown short cape, cream sleeves and sage waist tie, brown trousers and boots. Hold a short wooden sprig staff with pale green glowing seed the size of a small flower. Balanced chibi game-sprite proportions, roughly 2.9 heads high with large expressive eyes, complete visible boots and equipment, three-quarter pose facing slightly right, front and side of outfit readable. Side pieces stay within the sprite. Preserve the portrait's likeness and costume accents while drawing head and body as a single cohesive illustration. Crisp authentic 16-bit hand-placed square pixel clusters on a consistent approximately 96×128 native raster grid, bounded palette, dark pixel outline, distinct highlights and shadows, readable at a height of 65 CSS pixels. Keep the head a sensible 33 to 39 percent of the character height. Tall central figure with transparent padding, full alpha outside silhouette. No cast shadow below feet, no pedestal, no sky or background pixels, no text, no cards, no labels, no floating duplicate parts, no other figures.

#### 윤재

Use case: stylized-concept. Create ONE original full-body standing battle sprite for a family-friendly 2D tactics game, with a fully transparent background. The attached pixel-art portrait is the character likeness, expression and costume reference. The calm young swordsman from the portrait, short dark fringe and round cheeks, navy crossover tunic with ivory collar, brown waist sash, beige loose trousers, charcoal boots. Hold a narrow bright silver-blue fantasy sword angled down at one side, with a small bronze hilt, simple poised pose. Balanced chibi game-sprite proportions, roughly 2.9 heads high with large expressive eyes, complete visible boots and equipment, three-quarter pose facing slightly right, front and side of outfit readable. Side pieces stay within the sprite. Preserve the portrait's likeness and costume accents while drawing head and body as a single cohesive illustration. Crisp authentic 16-bit hand-placed square pixel clusters on a consistent approximately 96×128 native raster grid, bounded palette, dark pixel outline, distinct highlights and shadows, readable at a height of 65 CSS pixels. Keep the head a sensible 33 to 39 percent of the character height. Tall central figure with transparent padding, full alpha outside silhouette. No cast shadow below feet, no pedestal, no sky or background pixels, no text, no cards, no labels, no floating duplicate parts, no other figures.

</details>

## 배경 제작

내장 ImageGen에서 만든 배경은 [숲](../assets/forest.webp), [여울](../assets/river.webp), [사당](../assets/shrine.webp)에 저장했다. 등각 타일과 캐릭터, 효과는 게임이 직접 그린다.

<details>
<summary>배경별 생성 프롬프트</summary>

### 스테이지1

Use case: stylized-concept. Original indie tactical RPG battlefield backdrop, wide landscape approximately 16:10, no words. Authentic late 1990s 16-bit pixel-art environment, intentionally hand-placed crisp square pixel clusters at a low native resolution, rich limited palette. A Korean folkloric cedar forest at blue dawn, dark oversized cedar trunks and layered mossy branches frame far left and far right, distant misty blue-green mountains through a canopy opening high center, little amber fireflies and soft pink light. Forest floor in lower portion fades to deep muted jade. Scenic, balanced and cinematic, dark teal, sage and honey. A separate isometric playable grid will be composited in the central and lower part, keep that region dark, calm and low contrast; place recognizable detail in the top third and outside edges. Environment only, no characters, no creatures, no grids, no UI, no existing game assets, no watermark.

### 스테이지2

Use case: stylized-concept. Original indie tactical RPG battlefield backdrop, wide landscape approximately 16:10, no words. Authentic late 1990s 16-bit pixel-art environment, intentionally hand-placed crisp square pixel clusters at a low native resolution, rich limited palette. Moonlit Korean mountain stream at twilight, layered slate blue pine ridges and bright crescent moon in upper third; broad blue reflective water, reeds and stone banks hugging far left and right with small distant floating amber lantern lights. Atmospheric layering, restrained periwinkle, slate, turquoise and muted amber. A separate isometric playable grid will be composited in the central and lower part, keep that region dark, calm and low contrast; place recognizable detail in the top third and outside edges. Environment only, no characters, no creatures, no grids, no UI, no existing game assets, no watermark.

### 스테이지3

Use case: stylized-concept. Original indie tactical RPG battlefield backdrop, wide landscape approximately 16:10, no words. Authentic late 1990s 16-bit pixel-art environment, intentionally hand-placed crisp square pixel clusters at a low native resolution, rich limited palette. Ancient Korean mountain shrine at deep indigo dusk with grand distant curved roof silhouette, maple leaves and a few warm amber stone lanterns at far left and far right, violet fog, moonbeams, shadowed stone courtyard. Restrained violet, old plum, charcoal and copper. A separate isometric playable grid will be composited in the central and lower part, keep that region dark, calm and low contrast; place recognizable detail in the top third and outside edges. Environment only, no characters, no creatures, no grids, no UI, no existing game assets, no watermark.

</details>
