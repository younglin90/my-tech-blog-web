import type { CalculatorCategory, CalculatorMeta } from '@/lib/calculators'
import type { Locale } from '@/lib/i18n'

/**
 * 도구 페이지 본문 보강: 카테고리별 해석 지침과 적용 한계.
 * 계산기만 있는 페이지는 얇은 콘텐츠로 보이기 쉽다. 각 카테고리에서
 * 결과를 어떻게 읽고 어디까지 믿을 수 있는지를 독자가 바로 확인할 수 있게 한다.
 */
const GUIDE: Record<CalculatorCategory, Record<Locale, { read: string; limit: string }>> = {
  compressible: {
    ko: { read: '전압력 손실과 Mach 변화를 함께 보세요. 압력비만 보면 충격파 뒤의 비가역 손실을 놓치기 쉽습니다.', limit: '이상기체와 비점성 가정이 기본입니다. 실제 기체 효과, 경계층 분리, 3차원 형상은 반영되지 않습니다.' },
    en: { read: 'Read total-pressure loss together with the Mach change. Pressure ratio alone hides the irreversibility behind a shock.', limit: 'Ideal-gas, inviscid relations. Real-gas effects, boundary-layer separation, and 3D geometry are not included.' },
    ja: { read: '全圧損失とMach数の変化を合わせて見てください。圧力比だけでは衝撃波背後の不可逆損失を見落とします。', limit: '理想気体・非粘性の関係式です。実在気体効果、境界層剥離、3次元形状は含まれません。' },
    zh: { read: '请把总压损失与 Mach 数变化一起看。只看压强比会漏掉激波后的不可逆损失。', limit: '基于理想气体、无黏关系。未包含真实气体效应、边界层分离与三维几何。' },
    es: { read: 'Lee la pérdida de presión total junto con el cambio de Mach. La razón de presión sola oculta la irreversibilidad tras el choque.', limit: 'Relaciones de gas ideal sin viscosidad. No incluye gas real, separación de capa límite ni geometría 3D.' },
  },
  'internal-flow': {
    ko: { read: '마찰계수와 부차손실을 분리해서 보세요. 어느 쪽이 지배적인지에 따라 개선 방법이 달라집니다.', limit: '완전 발달 유동과 거칠기 상관식 범위 안의 값입니다. 입구 효과와 비원형 단면은 별도 확인이 필요합니다.' },
    en: { read: 'Separate friction factor from minor losses. Which one dominates decides how to improve the design.', limit: 'Fully developed flow within correlation ranges. Entrance effects and non-circular sections need separate checks.' },
    ja: { read: '摩擦係数と副次損失を分けて見てください。どちらが支配的かで改善方法が変わります。', limit: '十分発達した流れと相関式の範囲内の値です。入口効果と非円形断面は別途確認が必要です。' },
    zh: { read: '请把摩擦系数与局部损失分开看。哪一项占主导，决定了改进方法。', limit: '适用于充分发展流动与关联式范围。入口效应与非圆形截面需另行核查。' },
    es: { read: 'Separa el factor de fricción de las pérdidas menores. La dominante decide cómo mejorar el diseño.', limit: 'Flujo plenamente desarrollado dentro del rango de correlaciones. Entrada y secciones no circulares requieren revisión aparte.' },
  },
  aerodynamics: {
    ko: { read: '계수는 기준 면적과 속도 정의에 따라 달라집니다. 비교할 때는 기준을 먼저 맞추세요.', limit: '정상 상태 가정이 많습니다. 실속, 비정상 후류, 지면 효과는 포함되지 않을 수 있습니다.' },
    en: { read: 'Coefficients depend on reference area and velocity. Match the reference before comparing numbers.', limit: 'Mostly steady assumptions. Stall, unsteady wake, and ground effect may not be included.' },
    ja: { read: '係数は基準面積と速度の定義で変わります。比較前に基準を合わせてください。', limit: '定常仮定が中心です。失速、非定常後流、地面効果は含まれない場合があります。' },
    zh: { read: '系数取决于参考面积与速度定义。比较前请先统一参考量。', limit: '多为定常假设。失速、非定常尾流与地面效应可能未包含。' },
    es: { read: 'Los coeficientes dependen del área y velocidad de referencia. Iguala la referencia antes de comparar.', limit: 'Supuestos mayormente estacionarios. Entrada en pérdida, estela no estacionaria y efecto suelo pueden no incluirse.' },
  },
  turbomachinery: {
    ko: { read: '속도 삼각형의 각도와 일량을 함께 확인하세요. 한쪽만 맞으면 다른 쪽에서 손실이 커집니다.', limit: '평균선 해석 수준입니다. 날개 간섭, 팁 누설, 캐비테이션은 별도 모델이 필요합니다.' },
    en: { read: 'Check velocity-triangle angles and work together. Matching one while missing the other grows losses.', limit: 'Mean-line level analysis. Blade interaction, tip leakage, and cavitation need separate models.' },
    ja: { read: '速度三角形の角度と仕事量を合わせて確認してください。片方だけ合うと損失が増えます。', limit: '平均流線レベルの解析です。翼干渉、翼端漏れ、キャビテーションは別モデルが必要です。' },
    zh: { read: '请同时核查速度三角形角度与做功。只满足一侧会增大损失。', limit: '平均流线级分析。叶片干涉、叶尖泄漏与空化需要单独模型。' },
    es: { read: 'Revisa ángulos del triángulo de velocidades y trabajo a la vez. Cumplir uno y fallar el otro aumenta pérdidas.', limit: 'Análisis de línea media. Interacción de álabes, fuga de punta y cavitación requieren modelos aparte.' },
  },
  'porous-rheology': {
    ko: { read: '투과도와 점도 모델 선택이 결과를 좌우합니다. 입력 범위를 바꿔 민감도를 확인하세요.', limit: '균질 매질과 단순 구성방정식 가정입니다. 이방성과 전단 의존성은 제한적으로만 반영됩니다.' },
    en: { read: 'Permeability and viscosity model choice drive the result. Vary inputs to check sensitivity.', limit: 'Homogeneous medium and simple constitutive laws. Anisotropy and shear dependence are only partly reflected.' },
    ja: { read: '透水係数と粘度モデルの選択が結果を左右します。入力を変えて感度を確認してください。', limit: '均質媒体と単純な構成則の仮定です。異方性とせん断依存性は限定的です。' },
    zh: { read: '渗透率与黏度模型选择决定结果。请改变输入检查敏感性。', limit: '假设均质介质与简单本构关系。各向异性与剪切依赖仅部分反映。' },
    es: { read: 'La permeabilidad y el modelo de viscosidad dominan el resultado. Varía entradas para ver sensibilidad.', limit: 'Medio homogéneo y leyes constitutivas simples. Anisotropía y dependencia de corte solo parciales.' },
  },
  dimensionless: {
    ko: { read: '무차원수는 지배 현상의 비율입니다. 1보다 큰지 작은지로 어떤 항이 지배적인지 판단하세요.', limit: '대표 길이와 속도 선택에 따라 값이 달라집니다. 같은 현상도 정의가 다르면 비교할 수 없습니다.' },
    en: { read: 'A dimensionless number is a ratio of competing effects. Above or below one tells you which dominates.', limit: 'Values depend on chosen length and velocity scales. Different definitions are not directly comparable.' },
    ja: { read: '無次元数は競合する現象の比です。1より大きいか小さいかで支配項を判断してください。', limit: '代表長さと速度の選び方で値が変わります。定義が違えば直接比較できません。' },
    zh: { read: '无量纲数是竞争效应的比值。大于或小于 1 可判断哪一项占主导。', limit: '数值取决于所选长度与速度尺度。定义不同则不可直接比较。' },
    es: { read: 'Un número adimensional es una razón de efectos. Mayor o menor que uno indica cuál domina.', limit: 'Depende de las escalas elegidas. Definiciones distintas no son comparables directamente.' },
  },
  turbulence: {
    ko: { read: 'y+와 격자 해상도는 벽면 모델 선택과 함께 봐야 합니다. 모델이 요구하는 범위를 먼저 확인하세요.', limit: '평판 경계층 상관식 기반입니다. 압력구배, 곡률, 분리가 있으면 오차가 커집니다.' },
    en: { read: 'Read y+ and grid resolution together with your wall model. Check the range the model requires first.', limit: 'Flat-plate boundary-layer correlations. Pressure gradient, curvature, and separation increase error.' },
    ja: { read: 'y+と格子解像度は壁面モデルと合わせて見てください。モデルが要求する範囲を先に確認しましょう。', limit: '平板境界層の相関式に基づきます。圧力勾配、曲率、剥離があると誤差が増えます。' },
    zh: { read: '请把 y+ 与网格分辨率同壁面模型一起看。先确认模型要求的范围。', limit: '基于平板边界层关联式。压力梯度、曲率与分离会增大误差。' },
    es: { read: 'Lee y+ y resolución junto con tu modelo de pared. Revisa primero el rango que exige el modelo.', limit: 'Correlaciones de placa plana. Gradiente de presión, curvatura y separación aumentan el error.' },
  },
  'heat-transfer': {
    ko: { read: '열전달계수는 유동 조건과 물성 평가 온도에 민감합니다. 막온도 기준인지 확인하세요.', limit: '상관식 적용 범위(레이놀즈수, 프란틀수) 밖에서는 오차가 빠르게 커집니다.' },
    en: { read: 'Heat-transfer coefficients are sensitive to flow conditions and property temperature. Check the film-temperature basis.', limit: 'Outside correlation ranges of Reynolds and Prandtl numbers, error grows quickly.' },
    ja: { read: '熱伝達係数は流れ条件と物性評価温度に敏感です。膜温度基準か確認してください。', limit: '相関式の適用範囲（レイノルズ数、プラントル数）の外では誤差が急増します。' },
    zh: { read: '传热系数对流动条件与物性温度敏感。请确认是否以膜温度为准。', limit: '超出关联式的雷诺数与普朗特数范围后，误差迅速增大。' },
    es: { read: 'El coeficiente es sensible a condiciones y temperatura de propiedades. Verifica la base de temperatura de película.', limit: 'Fuera del rango de Reynolds y Prandtl de la correlación, el error crece rápido.' },
  },
  'reacting-flow': {
    ko: { read: '당량비와 체류시간을 함께 보세요. 화염 안정성은 두 값의 조합으로 결정됩니다.', limit: '단순 반응 모델 수준입니다. 상세 화학반응과 복사 열전달은 포함되지 않습니다.' },
    en: { read: 'Read equivalence ratio with residence time. Flame stability is set by the combination.', limit: 'Simple reaction-model level. Detailed chemistry and radiative transfer are not included.' },
    ja: { read: '当量比と滞留時間を合わせて見てください。火炎安定性はその組み合わせで決まります。', limit: '単純な反応モデル水準です。詳細化学反応と放射熱伝達は含まれません。' },
    zh: { read: '请把当量比与停留时间一起看。火焰稳定性由二者组合决定。', limit: '简单反应模型水平。未包含详细化学反应与辐射传热。' },
    es: { read: 'Lee la razón de equivalencia con el tiempo de residencia. La estabilidad de llama depende de la combinación.', limit: 'Nivel de modelo simple. No incluye química detallada ni radiación.' },
  },
  multiphase: {
    ko: { read: '밀도비와 표면장력 스케일을 먼저 확인하세요. 지배 무차원수가 바뀌면 현상 자체가 달라집니다.', limit: '계면 형상과 상변화는 단순화되어 있습니다. 실제 분열과 합체는 별도 모델이 필요합니다.' },
    en: { read: 'Check density ratio and surface-tension scale first. When governing groups change, the regime itself changes.', limit: 'Interface shape and phase change are simplified. Breakup and coalescence need separate models.' },
    ja: { read: '密度比と表面張力スケールを先に確認してください。支配無次元数が変わると現象自体が変わります。', limit: '界面形状と相変化は単純化されています。分裂と合体は別モデルが必要です。' },
    zh: { read: '先确认密度比与表面张力尺度。主导无量纲数改变时，流型本身也会改变。', limit: '界面形状与相变已简化。破碎与聚并需要单独模型。' },
    es: { read: 'Revisa primero razón de densidades y escala de tensión superficial. Si cambian los grupos, cambia el régimen.', limit: 'Interfaz y cambio de fase simplificados. Ruptura y coalescencia requieren modelos aparte.' },
  },
  numerics: {
    ko: { read: '안정성 한계와 정확도는 별개입니다. 한계 안에서도 해상도가 부족하면 결과는 부정확합니다.', limit: '선형 안정성 해석 기반입니다. 비선형 현상과 경계조건 영향은 포함되지 않습니다.' },
    en: { read: 'Stability limit and accuracy are separate. Inside the limit, under-resolution still gives wrong answers.', limit: 'Linear stability analysis. Nonlinear behavior and boundary-condition effects are not included.' },
    ja: { read: '安定限界と精度は別です。限界内でも解像度不足なら結果は不正確です。', limit: '線形安定性解析に基づきます。非線形現象と境界条件の影響は含まれません。' },
    zh: { read: '稳定性极限与精度是两回事。在极限内分辨率不足，结果仍不准确。', limit: '基于线性稳定性分析。未包含非线性行为与边界条件影响。' },
    es: { read: 'Límite de estabilidad y precisión son distintos. Dentro del límite, poca resolución da respuestas erróneas.', limit: 'Análisis lineal de estabilidad. No incluye comportamiento no lineal ni efectos de contorno.' },
  },
}

const HEADINGS: Record<Locale, { read: string; limit: string }> = {
  ko: { read: '결과 읽는 법', limit: '적용 한계' },
  en: { read: 'How to read the result', limit: 'Limits of this estimate' },
  ja: { read: '結果の読み方', limit: '適用限界' },
  zh: { read: '如何解读结果', limit: '适用限制' },
  es: { read: 'Cómo leer el resultado', limit: 'Límites de esta estimación' },
}

export function getToolGuideCopy(category: CalculatorCategory, locale: Locale) {
  const guide = GUIDE[category][locale] ?? GUIDE[category].en
  const headings = HEADINGS[locale] ?? HEADINGS.en
  return { guide, headings }
}

export function ToolGuide({ meta, locale }: { meta: CalculatorMeta; locale: Locale }) {
  const { guide, headings } = getToolGuideCopy(meta.category, locale)
  return (
    <section className="mt-8 grid gap-4 sm:grid-cols-2" aria-label={headings.read}>
      <div className="rounded-xl p-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <h2 className="mb-2 text-sm font-semibold" style={{ color: 'var(--text)' }}>{headings.read}</h2>
        <p className="text-sm" style={{ color: 'var(--text-muted)', lineHeight: 1.7 }}>{guide.read}</p>
      </div>
      <div className="rounded-xl p-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <h2 className="mb-2 text-sm font-semibold" style={{ color: 'var(--text)' }}>{headings.limit}</h2>
        <p className="text-sm" style={{ color: 'var(--text-muted)', lineHeight: 1.7 }}>{guide.limit}</p>
      </div>
    </section>
  )
}
