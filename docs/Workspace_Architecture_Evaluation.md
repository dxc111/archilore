# ArchiLore (筑界) — 多工作区 (Workspace / IP Universe) 架构与演进评估报告

**版本**: v1.0.0  
**评估对象**: ArchiLore 创作工作站从「单库多项目」向「多工作区 / IP 宇宙 (Universe)」演进的必要性、边界与落地架构  
**状态**: 深度架构评估与推荐落地路线图  

---

## 摘要与核心结论

> [!IMPORTANT]
> **结论先行**：
> 1. **强烈推荐划分 Workspace（工作区 / IP 宇宙）**。在专业网文连载、科幻世界观构建、游戏剧本与影视 IP 策划等严肃创作场景中，**「Workspace (IP 宇宙 / 创作集)」与「Project (具体某部单本作品)」是两个不同维度的核心认知实体**。
> 2. **不可将二者混为一谈**：单本小说（Project）拥有独立的卷章、正文、字数与剧情节点；而 IP 宇宙（Workspace）拥有共享的 **L0 绝对物理/魔法公理、L1 知识图谱、公用人物库（如贯穿多部作品的主角或神明）、地理空间与向量记忆库 (Vector Store)**。
> 3. **演进策略**：推荐采用 **「逻辑宇宙分组 (Phase 1) ➔ 物理本地文件夹 Vault (Phase 2)」** 的渐进式落地路径，既保持当前 Local-First 极速体验，又为用户提供类似 Obsidian Vault / VS Code Workspace 的专业数据主权与物理备份能力。

---

## 一、为什么需要分 Workspace？核心痛点与行业对标

### 1. 创作者的核心痛点分析

| 核心痛点 | 现象描述 | 不分 Workspace 的严重后果 |
| :--- | :--- | :--- |
| **设定资产跨作品复用** | 系列作品（如《灵能纪元 1：暗夜觉醒》、《灵能纪元 2：星海彼岸》、番外短篇）共享同一套力量法则与角色人设。 | 用户必须在每一部新作品中机械复制几十条公理与几十个人物档案；一旦母设定修改，无法级联更新。 |
| **世界观公理严防跨宇宙污染** | 创作者上午写硬科幻（公理：光速不可超越、能量严格守恒），下午写修仙玄幻（公理：元婴出窍、御剑飞行）。 | 若所有作品混杂在单库中，Pi Agent 在检索 RAG 或向量嵌入时将产生灾难性的**世界观串味与幻想**（如修仙小说中 AI 引用了量子力学公理）。 |
| **数据所有权与物理目录隔离** | 创作者希望将「赛博朋克项目集」保存在 `~/iCloud/Cyberpunk/` 并用 Git 追踪；将「商业代写项目」保存在本地不进云端。 | 当前全量存储于全局 `userData/data/archilore.db`，用户无法指定单宇宙存储目录，无法选择性网盘同步或团队协作。 |
| **工作室与多人多账号场景** | 编剧工作室中，不同编剧负责不同 IP 项目组。 | 单库难以实现权限或数据隔离。 |

---

### 2. 业界顶尖创作/开发工具的设计对标

| 软件 | 根容器 (Workspace 等级) | 子实体 (Project / Document 等级) | 核心隔离/共享机制 |
| :--- | :--- | :--- | :--- |
| **Obsidian** | **Vault (保管库 / 文件夹)** | Markdown 笔记 / 文件夹 | 独立的配置、插件、图谱索引与本地物理文件夹 |
| **VS Code** | **Workspace (工作区)** | Folder / Project / File | 独立的环境变量、扩展设置、检索范围 |
| **Scrivener** | **Project Bundle (`.scriv`)** | Binder (卷/章/人物研究卡片) | 物理自包含的文件包，设定与正文强绑定 |
| **World Anvil** | **World (世界母体)** | Novels / Articles / Maps | 一个世界母体下可挂靠多部小说与跑团剧本 |
| **Campfire** | **Universe (宇宙)** | Stories (故事) | 核心人物卡与设定集在 Universe 内全局共享 |

**对比可见**：专业的世界观构建与长篇创作工具（如 World Anvil、Campfire），均一致地采用了 **「Universe (世界/宇宙) ➔ Story (故事/小说)」** 的双层结构。

---

## 二、架构定义：Workspace vs Project 职责边界

```mermaid
flowchart TD
    subgraph W1["Workspace A: 【灵能纪元 · 赛博宇宙】 (物理文件夹 / 独立 Vault)"]
        direction TB
        L0_A["L0 绝对公理库 (光速上限、义体过载法则、神经契约)"]
        L1_A["L1 共享知识图谱与人物角色池 (林澈、治安局、巨型财阀)"]
        VEC_A["独立向量记忆库 (Vector Store A)"]
        
        subgraph P1["Project 1: 《暗夜觉醒》 (长篇小说 120万字)"]
            T1["卷章大纲树 + 正文 Block"]
            C1["出场角色引用 + 伏笔流"]
        end
        subgraph P2["Project 2: 《星海彼岸》 (长篇小说 100万字)"]
            T2["卷章大纲树 + 正文 Block"]
            C2["继承前作人物 + 继承世界观公理"]
        end
        subgraph P3["Project 3: 《边缘行者短篇集》 (番外剧本)"]
            T3["分场剧本"]
        end
        
        L0_A --> P1
        L0_A --> P2
        L0_A --> P3
        L1_A --> P1
        L1_A --> P2
        VEC_A --> P1
        VEC_A --> P2
    end

    subgraph W2["Workspace B: 【大苍仙途 · 修真宇宙】 (物理文件夹 / 独立 Vault)"]
        direction TB
        L0_B["L0 绝对公理库 (灵气潮汐、天劫因果、元婴寿元)"]
        L1_B["L1 宗门大阵、丹道灵药谱系、仙魔人物池"]
        VEC_B["独立向量记忆库 (Vector Store B)"]
        
        subgraph PB1["Project 1: 《凡人踏天录》"]
            TB1["修仙大纲 + 章节正文"]
        end
        
        L0_B --> PB1
        L1_B --> PB1
        VEC_B --> PB1
    end

    W1 -.->|"严防跨宇宙公理污染 (绝对隔离)"| W2
```

### 概念定义

1. **Workspace (工作区 / IP 宇宙 / 世界母体)**：
   - **定位**：世界观架构的最高自治单元；
   - **包含资产**：
     - **L0 绝对法则 (Axioms)**：该宇宙内所有故事共同遵守的物理法则、力量天花板、行为红线；
     - **人物核心库 (Characters Master Pool)**：核心主角、主要配角、神话历史人物；
     - **世界地理与社会架构 (World Graph & Entities)**：国家、星球、势力、等级制度；
     - **向量检索库 (Vector Embeddings)**：针对该宇宙全量设定与正文建立的专属索引；
     - **本地物理宿主**：对应的本地磁盘文件夹（如 `~/Documents/ArchiLore/CyberpunkUniverse`）。

2. **Project (作品 / 单本小说 / 剧本 / 篇章)**：
   - **定位**：该宇宙下的具体叙事载体；
   - **包含资产**：
     - **卷章大纲树 (Outline Nodes)**：分卷、分章、小节、故事线编排；
     - **富文本正文块 (Content Blocks)**：正文内容、段落版本历史；
     - **在场角色与特定关卡 (L3 Active Characters & Scene Context)**；
     - **未回收伏笔与局部冲突 (Foreshadowing & Story Beats)**；
     - **全书目标与进度**：今日码字目标、总字数统计、导出排版配置（EPUB/PDF/Typst）。

---

## 三、三种技术实现模式对比

| 方案 | 架构描述 | 优点 | 缺点 | 推荐指数 |
| :--- | :--- | :--- | :--- | :---: |
| **方案 A：单库逻辑分区 (Tenant Isolation)** | 全局单个 `archilore.db`，在 `projects` 上增加 `workspace_id` 外键，新增 `workspaces` 表。公理和角色关联到 `workspace_id`。 | 1. 架构改动极小，开发成本低；<br>2. 跨宇宙快速下拉切换。 | 1. 无法指定外部文件夹存储；<br>2. 无法用 Git 或云盘对单一宇宙独立备份。 | ⭐⭐⭐ |
| **方案 B：多库物理文件夹 Vault 模式 (Obsidian 模式)** | 每个 Workspace 对应用户选择的一个独立文件夹，内部包含 `.archilore/universe.db` 或 Markdown+JSON 数据。 | 1. 100% 本地优先，完全掌控数据；<br>2. 天然支持 Git、iCloud、网盘；<br>3. 极其干净的物理隔离。 | 1. 切换工作区需要重连 SQLite 句柄；<br>2. 搜索或图谱不能轻易全局汇聚。 | ⭐⭐⭐⭐ |
| **方案 C：双层混合演进模式 (推荐路线)** | **阶段一**：SQLite 内置 Workspace 分组与母宇宙资产继承（单库逻辑隔离）；<br>**阶段二**：引入物理 Vault 导出/导入与外部目录挂载。 | 1. 立即满足创作者多宇宙管理与防污染诉求；<br>2. 保证现有用户平滑无感升级；<br>3. 具备向专业工程级演进的完整扩展能力。 | 需两步渐进实施。 | ⭐⭐⭐⭐⭐ (强烈推荐) |

---

## 四、落地实施路线图 (Phased Implementation Roadmap)

### Phase 1: 逻辑工作区与 IP 宇宙分组 (当前可立即实施)
1. **数据模型升级**：
   - 新增 `workspaces` 表（`id, name, description, color, created_at`）；
   - 写入默认工作区 `default`（「主创世空间」）；
   - `projects` 表增加 `workspace_id`（外键级联）；
   - `axioms` 表与 `characters` 表增加 `is_universe_shared` 标记（默认 1，表示在当前 Workspace 下的所有 Project 自动继承）。
2. **界面交互升级**：
   - 顶栏下拉支持切换 Workspace / IP 宇宙；
   - 伴写微内核加载 L0/L1 上下文时，优先检索同 Workspace 下的公理与人物。

### Phase 2: 独立目录挂载与 Vault 化 (后续规划)
1. **物理目录映射**：
   - 允许用户在设置中「创建本地物理工作区」或「打开已有工作区文件夹」；
   - 工作区文件夹结构：
     ```text
     MyNovelUniverse/
     ├── .archilore/
     │   └── universe.db (SQLite)
     ├── 设定集/
     │   ├── L0_公理法则.md
     │   └── 人物图谱/
     ├── 作品1_暗夜觉醒/
     │   ├── 大纲.json
     │   └── 正文/
     └── 资源/ (角色立绘、概念图)
     ```
2. **Local-First 同步友好性**：
   - 用户可直接将该目录设为 Git 仓库进行 `git push`，或放入 Dropbox/OneDrive。

---

## 五、结论与行动建议

1. **确认划分 Workspace**：明确 ArchiLore 未来将以 **「IP 宇宙工作区 (Workspace) ➔ 卷章作品 (Project)」** 的专业创世工坊范式运作。
2. **下一步落地优先级**：
   - **P0**：状态栏与顶栏品牌体验修复（已在本轮完成）；
   - **P1**：在数据层与 IPC 层引入 `workspace` 基础数据实体，并在界面左侧顶栏无缝支持「IP 宇宙切换」；
   - **P2**：世界观公理与人物池的「宇宙全局级」复用。
