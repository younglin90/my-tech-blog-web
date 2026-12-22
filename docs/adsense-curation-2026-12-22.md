# 공개 범위 정리 (2026-12-22)

AdSense 사이트 페이지의 거절 사유는 "가치가 별로 없는 콘텐츠"다. 안내문은 충분한 고유 가치, 지속적인 큐레이션과 구조 관리, 실제 사용자 관심을 보이라고 한다. 이 정리는 앞의 두 가지에 대한 것이며 승인을 보장하지 않는다. 사용자 관심(검색 유입)은 이 변경으로 늘지 않는다.

## 기준

- **유지:** 본문 Python 코드를 다시 돌려 실린 출력이 재현되는 글. 한국어와 영어 모두 실행했다. 끝자리 반올림이나 반복수 1~2회 차이는 재현으로 봤다.
- **보강:** 색인 대상이었지만 코드가 실행되지 않거나, 출력이 다르거나, 출력이 실려 있지 않거나, 실행 예제가 없거나, 다른 글과 겹치는 글.
- **제외:** 이미 noindex였던 짧은 개념 노트.

분량만으로 나눈 글은 없다. 글별 근거와 필요한 자료는 `adsense-curation-2026-12-22.csv`에 있다.

| | 이전 | 이후 |
|---|---:|---:|
| 공개 언어 | 5 | 2 (ko, en) |
| 언어당 공개 글 | 223 | 99, 이후 13편과 12편을 되살려 124 |
| 언어당 태그 페이지 | 467 | 47 (글 3편 이상) |
| sitemap URL | 1,275 | 420, 이후 446, 다시 470 |

noindex만 붙이지 않고 페이지를 내린 이유: AdSense 심사는 사이트 자체를 보며, AdSense 크롤러는 Google 검색 크롤러와 별개다(https://support.google.com/adsense/answer/99376). noindex는 검색 결과에서만 빠지게 하므로 메뉴와 목록에 남은 글은 그대로 보인다.

## 되돌리기

`src/lib/publication.json` 하나만 고친다. 글과 번역 파일은 지우지 않았다.

- 글을 다시 공개: `heldPosts`에서 slug 줄을 지운다. 다른 글에서 그 글로 가던 링크도 함께 돌아온다.
- 언어를 다시 공개: `publicLocales`에 추가한다. 영어로 보내던 301도 사라진다.

## 12-22 되살린 글 13편

보강 후보 45편 가운데 코드나 출력만 고치면 되는 글이다. 한국어와 영어 코드를 다시 돌려 출력을 싣고, 본문 숫자와 결론을 그 출력에 맞췄다. 남은 보강 후보는 32편이다.

| 글 | 바뀐 내용 |
|---|---|
| `2026-04-24-flux-limiter-tvd-advection` | superbee L1 오차 0.0088, minmod 0.0339. "superbee는 사인파에서 1.3차"를 취소(측정 차수 1.89~2.33) |
| `2026-04-28-rankine-vortex-helmholtz` | 핵 평균 와도 3.924, 가장자리 칸을 빼면 4.000 |
| `2026-05-01-burgers-characteristics-shock-formation` | 충격 높이가 0.70으로 유지된다는 설명을 정정(t=1.2 엄밀해 0.577, 계산 0.554~0.570) |
| `2026-05-16-casulli-zanolli-2012-nested-newton-free-surface` | 특이 행렬의 원인은 해법이 아니라 저장량보다 많은 양수량. 하루 12.96으로 낮춰 10일 모두 계산 |
| `2026-05-21-complex-potential-cylinder-dalembert` | 항력은 정확히 0(이전 0.0061은 적분 구간 하나가 빠진 값), 양력 부호 규약 정리 |
| `2026-06-10-entropic-lattice-boltzmann-h-theorem` | "점성이 그대로다"를 정정(실효 점성 0.0088에서 0.0302로 3.4배) |
| `2026-06-11-boiling-curve-critical-heat-flux-leidenfrost` | 임계열유속 1.259 MW/m², Rohsenow 식과 만나는 과열도는 20.9°C |
| `2026-06-14-acoustic-interface-transmission-snell` | 반사파 측정 구간을 고쳐 반사계수 0.5641~0.6351이 해석해 0.6364로 수렴(이전 0.004) |
| `2026-06-15-bell-colella-glaz-unsplit-advection` | 최대 진폭 0.349/0.806을 0.447/0.904로 정정 |
| `2026-06-26-mrt-lbm-moment-space-collision` | Taylor-Green에서는 BGK가 발산하지 않음. 전단층 Re 30,000에서만 BGK가 t*=0.66에 발산 |
| `2026-06-28-implicit-surface-tension-capillary-timestep` | 음함수 진폭 1.000은 틀림(과감쇠). 감쇠를 넣은 명시적 한계는 0.815 |
| `2026-06-29-ser-cfl-ramping-pseudo-transient` | 반복수 588/34를 265/194로 정정하고 "17배 빠르다"를 취소 |
| `2026-07-06-unstructured-slope-limiter-barth-jespersen` | Venkatakrishnan K=0.3은 범위를 벗어남(최솟값 -0.0004가 아니라 -0.1004) |

일본어, 중국어, 스페인어판은 고치지 않았다. 그 언어를 다시 공개하려면 이 13편부터 새 본문으로 다시 번역해야 한다. 그전에는 옛 숫자가 남아 있다.

## 12-22 계산 예제를 넣어 되살린 글 12편

"계산 예제 추가"로 분류한 13편 가운데 12편이다. 글마다 질문을 하나로 좁히고, 실제로 돌린 코드와 출력, 결과 그림, 해석해나 직접 연 출처와의 비교를 넣었다. 한국어와 영어만 고쳤다.

| 글 | 결과와 바뀐 내용 |
|---|---|
| `2026-06-25-otto-diesel-air-standard-cycle` | 압축비를 맞추면 오토(61.7% 대 53.6%), 최고 압력을 맞추면 디젤(59.9% 대 53.4%)이 앞선다. 일정 비열은 효율을 6~7%p 높게 준다 |
| `2026-06-30-van-der-waals-real-gas` | NIST 밀도와 비교. van der Waals 오차는 10 MPa까지 2% 이내, 12 MPa에서 20% |
| `2026-06-08-continuous-collision-detection-inclusion-bisection` | 근의 공식은 선분 끝에서 6.4%, 시간 끝에서 10.9%를 놓치고 포함 판정은 12000개 모두 찾음 |
| `2026-06-16-surface-tension-contact-angle-csf` | Jurin 높이는 중심이 아니라 평균 높이. 중심과의 차이는 반경 1 mm 2.2%, 5 mm 58% |
| `2026-06-23-reynolds-analogy-friction-heat` | Prandtl 수 영향은 Colburn 보정으로 2% 이내, 압력 구배 영향은 보정되지 않고 박리 직전 13.5배 |
| `2026-07-20-lbm-bounce-back-zou-he-boundary-conditions` | 정정: "full-way의 벽은 절점 위, 1차 정확도"는 틀림. 두 방식의 벽 위치가 같고 BGK에서는 완화시간에 따라 움직임 |
| `2026-07-24-euler-characteristics-sound-waves` | 정정: 초음속이 상류로 못 보내는 것은 약한 신호뿐. 마하 1.2에서 충격파 앞뒤 압력비 1.513(양쪽 밀도가 같은 초기 압력비로는 2.053)을 넘으면 거슬러 올라감 |
| `2026-07-27-lbm-forcing-term-guo-shan-chen-edm` | 정정: 방식 간 차이는 uF가 아니라 F의 제곱. 채널 유동으로는 구별되지 않고 정지한 유체에서 드러남 |
| `2026-08-11-newton-vortex-and-viscous-decay` | 정정: 그림이 자유 와류를 뉴턴의 답으로 표시한 것을 고침(뉴턴은 주기가 거리에 비례). 원통이 돌기 시작한 뒤의 과정을 해석해와 비교 |
| `2026-08-20-franklin-stove-stack-effect-draft` | 질량 유량은 바깥 절대온도의 두 배에서 최대. 연기를 내려보내는 구조의 시동 통풍은 0.15~0.74 Pa |
| `2026-09-03-bernoulli-constant-across-streamlines` | 손실이 없어도 면적 평균 총압은 7.3% 줄 수 있고 질량 평균은 그대로 |
| `2026-11-25-couette-poiseuille-adverse-pressure-backflow` | 경사 패드의 역류는 틈 비 2에서 시작, 하중 최대는 2.189 |

되살리지 않은 글: `2026-08-24-lbm-boundary-node-unknown-pdf-framework`. 다른 공개 글(벽 위치 글 2026-07-20, 복셀화 글 2026-09-07)과 겹치고, 예제가 개수를 세는 데 그쳐 비공개 유지. 쓸 내용이 있으면 2026-07-20 글에 합치기.

남은 보강 후보는 20편이다(사용자 자료 필요 14편, 다른 글에 합치기 6편).
