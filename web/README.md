# Web 客户端

- `index.html` 设置日语页面、移动视口、对话框、样式和模块入口。
- `app.js` 路由、表单提交、按钮事件、忙碌保护与异常提示。新增页面在这里挂载。
- [pages](pages/README.md) 组织学生、老师和监护人页面。
- [learning](learning/README.md) 管理分步教学和图形操作。
- [ui](ui/README.md) 提供共享会话、组件与原创矢量插画。
- [styles](styles/README.md) 按用途拆分样式。

浏览器使用原生 ES 模块。新增公开资源需加入 `server/index.js` 白名单。业务规则优先放入 curriculum 或 server。角色视图由服务端返回的会话决定。

- [audio](audio/README.md) 原创题本地日语合成音频和署名。
