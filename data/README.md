# 本地运行数据

当前正式结构只使用 manabi.sqlite、manabi.sqlite-wal、manabi.sqlite-shm。默认创建全新库，不自动扫描或导入以前的档案。自定义 STUDY_DB 时请指向全新的专用库。

此前开发测试的 study.sqlite、study.sqlite-wal、study.sqlite-shm、families.sqlite、families.sqlite-wal、families.sqlite-shm 已停用，保留在本机，程序不读取。数据库文件不提交版本库。不要在开发环境输入真实儿童资料。
