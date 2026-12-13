# 脚本

`start.ps1` 查找 Node.js，优先使用 PATH 中的 node，找不到时检查本机 Codex 运行环境，切换到项目根目录并启动服务。端口默认 4173，可通过 -Port 修改。Windows 根目录的 start.cmd 会调用它。

- build_audio.py 在开发环境从课程生成本地音频。需 Python 3.12、pyopenjtalk-plus 0.4.1.post10、numpy 和 lameenc。应用运行无需 Python。运行 python scripts/build_audio.py 后核对 web/audio 中的音频和索引。

- 只重建新单元的读题文件可以执行 python scripts/build_audio.py 24，参数为起始单元编号。
