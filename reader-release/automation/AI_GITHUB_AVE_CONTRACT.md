# AVE Reader · AI / GitHub / AVE 边界（2026-12-01）

## 目前已确认
- 代码管理：`initial2024/avenqir-site`，公开仓库；助手可通过已连接 GitHub 工具提交程序。
- 应用：`practice-ave.claua.de`，独立 MySQL `pfsa_43505241_reader`，不可触碰其他 AVENQIR 数据库。
- V4.4 数据库已由用户确认初始化；历史成绩权威性尚未核验，`AUTHORITATIVE_HISTORY_UNVERIFIED` 必须继续阻断发卷。
- 免费主机的 JavaScript/Cookie 验证可能拦截服务器对服务器 HTTP API。GitHub Actions 外部 HTTP 请求失败时不得假装成功、不得跳过验证，也不得声称数据库不可用。
- V4.7 浏览器修复会在同源请求中保留站点 Cookie，API 响应非 JSON 时提供安全诊断。此前 V4.6 离线候选仍含 `credentials: 'omit'`，不能直接视作已上线修复。

## 模型应如何接手工作
1. **代码**：由助手经 GitHub connector 提交到本仓库，Actions 对照源码做静态校验，再经既有隔离 FTPS 工作流发布。用户不需要手工复制源码到 GitHub。
2. **选文与制题**：核实公开来源、发布日期、题材、改编许可；生成英语一难度、300–550 词、5 题、四选一、逐句翻译、证据跨度及干扰项分析的候选题包。入库前调用当前后端 `Quality::validate` 与不同审校角色的真实审核流程。
3. **题包内容、答案、个人成绩、令牌**：不得提交到本公开仓库的源码、Issues、日志、Actions artifacts。若建立私有内容仓库或受保护收件箱，先证明访问控制和生命周期。
4. **数据库读写**：只有已授权的 AVE 后端可接受 `author` 等专用角色令牌。九角色令牌以及数据库密码仅保存在安全凭据存储中，绝不印在日志或网页源码中；令牌与用户聊天共享后必须轮换。
5. **学习历史**：先从经授权的 AVE 读取当前权威记录，再核对旧平台历史；未对齐不能标记 `history_verified=true`。
6. **动态发卷**：前置条件为可信历史、独立审校通过、允许的难度与一次性发卷控制。助手生成候选 ≠ 通过审校 ≠ 获准自动发卷。

## 执行状态与熔断条件
- **CODE_READY**：代码检查通过，但尚未证明主机执行。
- **HOST_BLOCKED**：主机返回 HTML 验证页、DNS 不可用或网络超时；只诊断，不发卷。
- **AUTH_BLOCKED**：角色令牌失效或配置不一致；不得回退未鉴权接口。
- **HISTORY_UNVERIFIED**：保留 HOLD，不自动发卷。
- **REVIEW_PENDING**：题包缺审校证据，不发布。
- **ISSUE_READY**：全部条件满足且获得可审计发卷回执。

## 不应采用的方案
- 让用户把完整 token/seed 粘贴进聊天或公开 GitHub。
- 使用 Cloudflare 旧 KV 的历史记录自动覆盖已初始化的 AVE 数据库。
- 将 GitHub Actions “成功”视为 API 返回 JSON、MySQL 登录成功或新题发放成功。
- 为绕过主机 JS 验证，冒充浏览器或伪造安全 Cookie；优先使用允许的同源浏览器请求或迁移到真正支持机器 API 的宿主。
