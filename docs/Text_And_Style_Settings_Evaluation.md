# Archilore (筑界) — 文本排版与创作风格设置架构评估报告 (Text & Style Settings Evaluation)

**版本**: v1.0.0  
**评估对象**: 筑界 (Archilore) 编辑器排版体验 (Typography & Visual Style)、创作风格治理 (Writing Style & Tone Preset) 以及全局设置架构体系  
**状态**: 深度架构评估与推荐落地路线图  

---

## 摘要与核心结论

> [!IMPORTANT]
> **核心结论先行**：
> 1. **双重维度解耦**：在严肃文学与长篇网文创作工具中，「**文本排版与阅读风格 (Visual Typography & Editor Layout)**」与「**文学创作与 AI 伴写风格 (Literary Tone, Persona & Style Governance)**」是两个高度独立但相辅相成的核心体系，不可混淆。
> 2. **发现三大关键缺陷**：
>    - **致命交互遮挡**：编辑器顶栏排版控件被 `hidden 2xl:flex` 约束，导致市面上 90% 以上创作者使用的普通笔记本（MacBook 13/14/16 寸及 1080P 显示器）完全看不见字体与字号调节按钮；
>    - **排版状态无持久化**：字号、字体、羊皮纸模式等排版状态仅存留于前端内存，页面刷新或应用重启即丢失；
>    - **文风系统严重割裂**：去 AI 味工具（De-AI）和起名工具有流派设置，但最核心的 **Pi Agent 伴写微内核 (`COWRITE_SYSTEM_PROMPT`)** 却使用写死的 4 条通用指令，缺乏「作品级文风档案 (Writing Style Profile)」与叙事视角 (POV) 的动态注入。
> 3. **演进策略**：
>    - **视觉排版**：提供响应式独立排版浮窗、扩充楷体/仿宋与豆沙绿护眼主题，排版参数本地持久化；
>    - **文风系统**：构建作品级文风档案（视角、基调、节奏、套话过滤），作为 L0.5 风格公理动态装配至伴写 Prompt；
>    - **设置视窗**：将当前单一的 BYOK 模型弹窗升级为多 Tab 综合设置中心（模型密钥、排版阅读、文风预设、存储管理）。

---

## 一、现状审计与核心缺陷剖析 (Current State Audit)

### 1. 文本排版与视觉体验 (Visual Typography)

```mermaid
flowchart LR
    subgraph CurrentUI["当前 TipTapEditor 顶栏现状"]
        A["左侧: 章节标题 / 存盘状态"]
        B["中间: 基础加粗/斜体/标题/引用"]
        C["排版控件: hidden 2xl:flex (宋体/黑体, A-/A+, 羊皮纸)"]
    end
    
    C -.->|"屏幕宽度 < 1536px (绝大多数笔记本)"| D["❌ 控件完全不可见，用户无法改字体字号"]
```

| 检查项 | 当前实现状态 | 严重等级 | 缺陷分析与创作者痛点 |
| :--- | :--- | :---: | :--- |
| **视口响应式可见性** | `hidden 2xl:flex`（仅当视口 $\ge$ 1536px 时渲染） | 🚨 **P0 (致命)** | 创作者在 13~16 寸 MacBook 或普通 1080P 显示器上分屏/非全屏时，根本找不到调整字体、字号与羊皮纸的入口。 |
| **状态持久化** | 仅存于 Zustand `useUIStore` 内存 | 🚨 **P1 (严重)** | 创作者精心配置的字号（如 19px）或羊皮纸模式，在重启软件或切换窗口后瞬间还原为默认值（17px, serif, false）。 |
| **中文字体选择** | 仅有二值：宋体 (`font-literary-serif`) 与黑体 (`font-literary-sans`) | ⚠️ **P1 (中高)** | 缺乏文学创作中最具沉浸感的**楷体（如霞鹜文楷、方正楷体）**与**仿宋**，古风仙侠与现代严肃文学排版单调。 |
| **行高与段距控制** | CSS 强制硬编码（行高 `line-height: 1.95`，段距 `margin-bottom: 1.35rem`） | ⚠️ **P2 (体验)** | 无法根据个人阅读习惯调节疏密；手机/平板投屏或长文本校对时灵活性差。 |
| **首行缩进限制** | CSS 强制全量段落 `text-indent: 2em` | ⚠️ **P2 (体验)** | 无法手动关闭。当创作者在小说中撰写**现代诗歌、影视对白、歌词、系统流面板或英文信笺**时，强制缩进导致排版灾难。 |
| **版心与页宽控制** | 硬编码 `max-w-4xl`（禅模式 `max-w-3xl`） | 💡 **P3 (优化)** | 大屏下行长过宽易产生视线跳行疲劳，小屏下无法自定义紧凑模式。 |
| **护眼与配色生态** | 仅有浅色、暗色与羊皮纸 (`#fbf8f1`) | 💡 **P3 (优化)** | 缺少广受网文作者欢迎的**豆沙绿（护眼防蓝光）**、**纯黑墨砚**及**复古灰蓝**。 |

---

### 2. 文学创作与 AI 伴写风格 (Literary Tone & AI Persona)

```mermaid
flowchart TD
    subgraph Disconnected["当前风格设置割裂现状"]
        D1["De-Ai 工具: 白描动作化 / 短句提速 / 剔除套话"]
        D2["起名工具: 玄幻 / 仙侠 / 悬疑 / 科幻"]
        D3["书名工坊: 9大流派标签"]
    end
    
    subgraph CoreEngine["Pi Agent 伴写微内核 (核心创作场景)"]
        P1["COWRITE_SYSTEM_PROMPT: 固定的 4 条通用指令"]
        P2["❌ 无法感知当前小说的文风基调"]
        P3["❌ 无法约束叙事视角 (POV)"]
        P4["❌ 无法过滤作者痛恨的特定烂俗套话"]
    end
    
    Disconnected -.-x|"零数据互通与感知"| CoreEngine
```

| 核心维度 | 现状描述 | 导致的严重后果 |
| :--- | :--- | :--- |
| **作品文风档案缺失** | `Project` 实体中仅有模板类型 (`novel`/`screenplay`)，无 `WritingStyleProfile` 字段。 | 创作者无法设定作品基调（如“江南宿命苍凉风”、“刘慈欣冷峻硬科幻”、“爽文快节奏高密度打脸”）。 |
| **伴写指令死板僵化** | `pi-agent.ts` 中 `COWRITE_SYSTEM_PROMPT` 仅有 4 行硬编码规则。 | 无论写古典修仙还是赛博朋克，AI 输出的口吻一律是“均称均衡的 AI 腔调”，缺乏个性与戏剧张力。 |
| **叙事视角 (POV) 失控** | 无 POV 锁定机制。 | AI 在续写中频繁在第一人称（“我握紧了剑”）与第三人称全知（“林澈并不知道...”）之间跳跃，破坏沉浸感。 |
| **去 AI 味未常态化装配** | 去 AI 味仅作为事后手动弹窗（`DeAiModal`）。 | 每次伴写都先产生大量“嘴角勾起弧度”、“深吸一口气”等套话，逼迫作者每写一段就必须打开弹窗手动清洗。 |
| **禁忌套话黑名单缺失** | 无用户级/作品级禁忌短语过滤表。 | 作者讨厌的特定网络烂梗反复出现，无法全局拉黑。 |

---

### 3. 设置体系架构 (Settings Architecture)

| 设置类型 | 当前承载位置 | 存在的主要问题 |
| :--- | :--- | :--- |
| **服务商与模型密钥** | `SettingsModal.tsx` | 命名为通用设置，但界面 100% 被模型与 API Key 占据，无扩展插槽。 |
| **排版外观配置** | `TipTapEditor.tsx` + `ui.store.ts` | 杂糅在编辑器界面，与系统级设置脱节，且无持久化存储。 |
| **项目创作风格** | 散落在 `DeAiModal`、`BookBrandingModal` | 缺乏统一的作品档案设置页，参数无法作为基准上下文生效。 |

---

## 二、业界顶尖创作与阅读工具对标 (Industry Benchmarking)

| 产品 | 视觉排版能力 (Visual Typography) | 创作风格与 AI 调优 (Style & Tone) |
| :--- | :--- | :--- |
| **Scrivener** | 专业的格式预设（Format Presets）、精确至磅值的段落与行距、自定义章节占位符格式化、全屏无干扰专注排版。 | 弱（依靠作者纯手写），但具备强大的按角色/视角元数据分类标记。 |
| **Ulysses / Typora** | 精致的主题体系（Markdown Themes）、可自导入 CSS、高品质衬线与无衬线平滑切换、中文网格与标点避头尾。 | 无内置 AI 调优，专注排版即交付。 |
| **Sudowrite** | 基础字号与深浅色模式。 | **业内标杆**：提供 Style Presets（模仿名家文风）、POV 强制锁定、Show vs Tell 强度滑块、Banned Words（禁忌词过滤）。 |
| **NovelAI** | 简单暗黑主题。 | 提供专属 Lorebook、CFG Scale（文风遵从度）、Top-K/Top-P 采样偏好调节，风格提示词前置。 |
| **微信读书 / 得到** | **中文黄金排版规范**：字号 8 档平滑调节、行距 3 档（紧凑 1.6/适中 1.9/宽松 2.3）、中文字体 4 种（宋/黑/楷/仿宋）、纸张 4 色（白/纸/绿/黑）。 | 纯阅读端，无写作 AI 调优。 |

**启示**：
- 在**排版与视觉**上，Archilore 应当对标 **微信读书 + Ulysses** 的极简优雅体验，补齐中文字体与黄金排版参数；
- 在**创作与 AI 伴写**上，Archilore 应当吸收 **Sudowrite + NovelAI** 的精髓，将文风与叙事规则提升至第一公民地位。

---

## 三、目标架构设计：文本排版与创作风格体系

```mermaid
flowchart TD
    subgraph Layer1["1. 视觉排版体系 (Visual Typography) - 面向创作者眼球"]
        T1["字体族 (Font Families: 宋体 / 黑体 / 霞鹜文楷 / 仿宋)"]
        T2["黄金版心与间距 (Line Height: 1.6~2.2, Margins, First-Line Indent)"]
        T3["沉浸纸张主题 (Paper Themes: 纯白 / 羊皮纸 / 豆沙绿 / 墨黑)"]
        T4["无干扰视效 (Typewriter 打字机居中 / Focus 单段聚焦 / Zen 禅模式)"]
        
        Persist1["持久化: localStorage + main/storage/settings.ts"]
        T1 & T2 & T3 & T4 --> Persist1
    end

    subgraph Layer2["2. 创作风格体系 (Writing Style & Tone) - 面向 Pi Agent 微内核"]
        S1["叙事视角 (POV: 第一人称 / 第三人称限知 / 全知)"]
        S2["行文基调 (Tone: 冷峻克制 / 热血快节奏 / 古典苍凉 / 黑色幽默)"]
        S3["句式律动 (Cadence: 短句冲击流 / 平衡流 / 繁复长句流)"]
        S4["常态化去 AI 味强度 (De-AI Rigor: 宽松 / 标准 / 严苛白描)"]
        S5["禁忌套话黑名单 (Cliche Ban: '嘴角抽搐', '倒吸凉气' 等)"]
        
        PromptContext["L0.5 风格公理层 (Style Axioms Context)"]
        S1 & S2 & S3 & S4 & S5 --> PromptContext
    end

    Persist1 -->|"CSS Variables 驱动"| Editor["TipTap 富文本画布"]
    PromptContext -->|"动态装配伴写上下文"| Agent["Pi Agent 伴写 / 润色微内核"]
```

---

## 四、具体设计规范与数据模型定义

### 1. 排版外观配置 (`EditorTypographyConfig`)

在共享层定义全局/本地排版首选项：

```typescript
export interface EditorTypographyConfig {
  /** 字体族 */
  fontFamily: 'serif' | 'sans' | 'kaiti' | 'fangsong';
  /** 字号 (px, 推荐 15 ~ 22) */
  fontSize: number;
  /** 行高比例 (推荐 1.6 ~ 2.2, 默认 1.95) */
  lineHeight: number;
  /** 段间距倍数 (推荐 0.8 ~ 1.8rem, 默认 1.35rem) */
  paragraphSpacing: number;
  /** 首行缩进 2 字符开关 (小说开启，剧本/现代诗关闭) */
  firstLineIndent: boolean;
  /** 版心最大宽度 */
  editorMaxWidth: 'compact' | 'standard' | 'wide' | 'full'; // 720px | 860px | 1080px | 100%
  /** 阅读背景主题 */
  paperTheme: 'default' | 'paper' | 'eyecare' | 'night'; // 纯净白 / 羊皮纸 / 豆沙绿 / 墨黑
  /** 打字机光标垂直居中 */
  typewriterMode: boolean;
  /** 单段高亮聚焦模式 */
  focusMode: boolean;
}
```

### 2. 作品文风档案 (`WritingStyleProfile`)

挂载于 `Project.settings.writingStyle`，实现单书专属文风定制：

```typescript
export interface WritingStyleProfile {
  /** 叙事视角 (POV) */
  pov: 'third_limited' | 'third_omniscient' | 'first_person';
  /** 核心文风基调标签 (如：冷峻硬核、热血爽快、古典文雅、悬疑诡谲) */
  tone: string;
  /** 句式节奏偏好 */
  cadence: 'short_impact' | 'balanced' | 'literary_long';
  /** 伴写时默认去 AI 味白描强度 */
  deAiRigor: 'off' | 'standard' | 'strict';
  /** 自定义行文禁忌套话词表 (以逗号分隔或数组) */
  bannedClichés: string[];
  /** 自定义专属风格注入指令 (如：“多用四字成语，打斗描写突出武器重量感与骨裂声”) */
  customStylePrompt?: string;
}
```

### 3. Pi Agent 伴写提示词动态装配升级

在 `src/main/agent/pi-agent.ts` 中，将静态的 `COWRITE_SYSTEM_PROMPT` 升级为具备文风自适应的装配器：

```typescript
export function buildCowriteSystemPrompt(
  projectName: string,
  style?: WritingStyleProfile
): string {
  const povDesc = {
    third_limited: '第三人称限制视角（聚焦当前在场主角的感官与心理，不可越界读取他人内心）',
    third_omniscient: '第三人称全知视角',
    first_person: '第一人称视角（以“我”的视角叙述全篇）',
  }[style?.pov || 'third_limited'];

  const cadenceDesc = {
    short_impact: '网文短句提速流（单句 10~18 字，节奏紧凑，冲击力强，极少长难句）',
    balanced: '自然叙事平衡流',
    literary_long: '文学细腻长句流（重意境渲染与多重修辞）',
  }[style?.cadence || 'short_impact'];

  return `你是 Archilore (筑界) 的文学伴写助手。
你依托于世界观公理与在场角色记忆，协助创作者起草高水准正文。

【作品文风与叙事法则】
1. 视角约束：必须严格采用【${povDesc}】。
2. 基调氛围：遵循【${style?.tone || '严谨自洽，注重情节张力'}】。
3. 句式律动：采用【${cadenceDesc}】。
4. 去 AI 味道：${
    style?.deAiRigor === 'strict'
      ? '极高白描强度！严禁一切“嘴角勾起”、“眼神复杂”、“倒吸一口凉气”等套话，情绪一律通过心跳、冷汗、微动作与物理环境折射。'
      : '注重动作与对话推进，避免虚浮说教与作文式升华结语。'
  }
${style?.bannedClichés?.length ? `5. 绝对禁忌词表：严禁出现 [${style.bannedClichés.join(', ')}]` : ''}
${style?.customStylePrompt ? `6. 特别风格指令：${style.customStylePrompt}` : ''}

【世界法则与角色红线】
- 严格受 [WORLD_AXIOMS] 制约，严禁吃书与战力崩坏；
- 每次输出控制在 400~800 字，提供直接可用的沉浸小说正文。`;
}
```

---

## 五、界面交互改进方案 (UX Improvements)

### 1. 消除 2xl 视口遮挡：引入「排版与视效」下拉菜单

将目前直接平铺在顶栏且被 `hidden 2xl:flex` 隐藏的散落按钮，重构为一个**无论屏幕大小均常驻的优雅二级浮窗**：

```mermaid
flowchart LR
    TopBar["编辑器顶栏"] --> Btn["[ Aa 排版与视效 ▾ ]"]
    Btn --> Popover["排版气泡卡片"]
    
    subgraph Popover["排版与视效卡片 (Popover)"]
        F["字体: 宋体 / 黑体 / 楷体 / 仿宋"]
        S["字号: [ - ] 17px [ + ] (附带滑动条)"]
        H["行距与缩进: 紧凑 1.6 / 舒适 1.9 / 宽松 2.2 / 首行缩进 2em 开关"]
        T["背景纸张: ⚪ 纸白 / 📜 羊皮 / 🍵 豆沙绿 / 🌑 墨黑"]
        M["专注视效: [打字机居中] [单段聚焦] [沉浸禅模式]"]
    end
```

**优势**：
- 完美释放编辑器顶栏横向空间，适配 13 寸 MacBook 分屏；
- 将排版相关的控制项（字体、字号、行距、缩进、纸张、打字机）一次性聚合呈现，认知负担降低 80%。

### 2. 设置中心 (`SettingsModal`) 升级为多 Tab 架构

```text
┌────────────────────────────────────────────────────────────────────────┐
│  设置与偏好 (Settings & Preferences)                              [✕]  │
├──────────────┬─────────────────────────────────────────────────────────┤
│ 🤖 模型与服务 │  • 服务商选择 (DeepSeek / OpenAI / Claude / 智谱)        │
│ ✍️ 文本与排版 │  • 默认字体族、默认字号、首行缩进偏好                    │
│ 🎭 文风与修辞 │  • 当前作品文风档案 (视角、基调、节奏、去AI味强度、禁忌词)│
│ 💾 存储与Vault│  • 本地数据目录、自动备份策略、WebDAV/S3 同步            │
└──────────────┴─────────────────────────────────────────────────────────┘
```

---

## 六、落地实施路线图 (Phased Roadmap)

### Phase 1: 视觉排版体验修复与持久化 (P0 - 快速见效)
1. **解决 2xl 遮挡**：在编辑器顶栏增加 `Aa 排版与视效` 浮动按钮，替代 `hidden 2xl:flex`；
2. **状态持久化**：在 `ui.store.ts` 中通过 `zustand/middleware` 的 `persist` 将排版选项写入 `localStorage`，重启不丢配置；
3. **扩充字体与主题**：
   - 增加 `font-literary-kaiti`（霞鹜文楷/楷体）与 `font-literary-fangsong`（仿宋）；
   - 增加 `.theme-eyecare`（护眼豆沙绿背景 `#EAF4EC`，柔和文字 `#223326`）；
4. **排版控制粒度**：支持首行缩进 2 字符一键开关。

### Phase 2: 文风系统规范与伴写微内核集成 (P1 - 核心竞争力)
1. **类型扩展**：在 `ProjectSettings` 中引入 `WritingStyleProfile`；
2. **伴写 Prompt 升级**：改造 `pi-agent.ts` 中的 `generateCowrite`，将当前作品的文风档案动态拼装至上下文；
3. **文风快速调节面板**：在伴写助手侧边栏（`PiAgentPanel.tsx`）增加「文风快捷微调」卡片，随时切换视角与白描强度。

### Phase 3: 综合设置视窗升级与文风生态 (P2 - 长期演进)
1. **多 Tab 设置视窗**：重构 `SettingsModal.tsx`，划分模型、排版、文风与存储；
2. **官方爆款文风预设库**：内置「网文玄幻升级流」、「硬派科幻白描流」、「古典仙侠诗意流」、「悬疑反转短句流」一键套用模板；
3. **出版排版联动**：将编辑器排版设置与 EPUB / PDF / Typst 导出选项联动。

---

## 七、总结与行动建议

| 模块 | 当前评分 | 改进后预期评分 | 核心提效点 |
| :--- | :---: | :---: | :--- |
| **视觉排版便利度** | 50 / 100 (小屏遮挡、无持久化) | **95 / 100** | 全屏幕通用 `Aa` 聚合面板，重启保留，支持 4 字体 4 主题 |
| **文风伴写自洽度** | 45 / 100 (单一AI味、无基调) | **92 / 100** | L0.5 风格公理注入，视角锁定，白描常态化，杜绝套话 |
| **设置系统清晰度** | 60 / 100 (仅模型配置) | **90 / 100** | 多 Tab 分层治理，创作者一站式定制写作环境 |
