# 测试

从项目根目录运行 `node --test tests/*.test.js`。无需浏览器依赖。集成用例启动临时端口及内存数据库，不访问产品库。

| 文件 | 覆盖范围 |
| --- | --- |
| structure.test.js | 确认目录索引与相对链接，核对版本、需求编号、标题、逐项状态及模块汇总 |
| helpers.js | 临时子进程、随机端口、Cookie 客户端和进程清理 |
| course.test.js | 对照预期答案表验证 32 个单元 × 6 个版本、末步答案与选项 |
| review.test.js | 48 小时与 7 天边界、题池去重、发布前记录不抵扣新任务 |
| api.test.js | 角色隔离、单次邀请、图片权限、任务更正、首答保护、重复提交、解绑 |
| browser.js | Edge 端到端走查、年级切换、教学交互、暂停续做和双浏览器师生联动 |

浏览器测试另需本机 Edge 与 Playwright。已安装 Node 包的环境运行 `node tests/browser.js`。也可安装开发依赖 `npm install --no-save --package-lock=false playwright`。当前 Codex Windows 环境有现成模块时可用以下命令。

```powershell
$env:NODE_PATH = "$env:USERPROFILE\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\node_modules"
node tests/browser.js
```

移动宽度使用浏览器视口模拟。真实触控、语音质量、儿童学习效果和线上并发不在自动化覆盖范围内。

- tutor.test.js 覆盖等价分数、全题库验算、误判修正、权限、重读与复测撤销。

- fixture.js 启动本地 Responses 模拟器和独立内存库，不读生产凭据。
- worksheet.test.js 验证权限、分题、等式、追问、图解、变式和报告。
- worksheet-browser.js 在 Edge 窄屏下测试整页识别、AI 追问和报告。运行 node tests/worksheet-browser.js。只验证模拟服务契约。

- connections.test.js 校验家庭隔离、登录签名、权限拒绝、流错误、密钥目的地址与 Windows 加密往返。
- oauth-browser.js 通过 Edge 拦截模拟授权页面，覆盖首次授权设 PIN、免填 ID 重登、关联、测试调用、退出、解绑和 API 模型列表切换。
- oauth-fixture.js 仅在临时内存子进程模拟签名和网络响应，不能在实际服务加载。

- classroom.test.js 核对全部课堂答案、板书、音频覆盖和权限、重试、判定保留。单独检查练习单的特殊参数。
- classroom-browser.js 在 Edge 验证三个互动专题与一年级课程的暂停、操作、反馈、续学和总结。

- coach.test.js 验证教师动作、识别回答、受限图元、授权、错题迁移与记录隔离。
- coach-browser.js 验证对话、动态切换图形、拖动与中断、课堂续接。可设置 TEST_COACH_MIC=1，使用 TEMP 下的 mori-spoken.wav 测试日语识别。
family.test.js 验证家庭成员、设备、课堂授权、独立记忆和档案迁移。
family-browser.js 模拟家长与独立儿童浏览器的邀请、登录、授权和窄屏检查。
