# 真实后端联调报告

执行日期：2026-10-08。最终完整批次：`uitest_muz2m20t`。

## 结果

**13/13 组真实联调检查通过，退出码 0。** 测试直接连接原网关、Oracle、Fabric 和 IPFS，没有拦截 `/api` 请求或用 Mock 替代业务数据。

| 检查 | 结果 |
| --- | --- |
| 管理员登录、HttpOnly Cookie、CSRF | 通过 |
| 匿名拒绝、普通用户权限、缺少 CSRF | 401/403 符合预期 |
| 注册两个独立账号 | 通过 |
| 资料、个人介绍读写、跨账号拒绝 | 通过 |
| 测试账号间消息、未读与已读 | 通过 |
| TOTP 设置、确认、登录挑战、停用 | 通过 |
| 真实浏览器登录、上传、IPFS、审批、搜索 | 通过 |
| 真实 SSE 连接和 FILE_ACCESS 事件 | 通过 |
| Fabric PERMIT、流式内容、正常收据 | 通过 |
| Fabric 角色 DENY、会话撤销、撤销收据 | 通过 |
| 八页、四个视口、中英文切换 | 通过 |
| 密码修改、会话撤销、退出 | 通过 |
| 删除本次新建账号和文件 | 通过 |

关键证据：

- IPFS 保存 AES-256-GCM 密文；真实管理员预览和授权流解密后的内容与上传原文一致。
- 普通测试账号访问管理接口及其他账号私密资料返回 403；匿名访问返回 401；Cookie 请求缺少 CSRF 返回 403。另行实测 Oracle 无签名请求返回 401。
- 真实 Fabric 角色条件不满足时返回 DENY，满足策略时返回 PERMIT。SSE 接收到 FILE_ACCESS 事件及 DT/CE 字段。
- 查询到本批次 3 份真实链上收据，其中两份为正常传输，一份为撤销。撤销原文件 131072 字节，链上记录 `bytesDelivered=0`、`wasRevoked=true`、`compliant=true`。HTTP 响应包含 169 字节终止提示，提示文字不计为已交付文件字节。
- 八页 × 1440/1024/768/375px = 32 个真实数据页面/视口组合。检查 64 次英文/中文切换、语言属性、布局宽度，页面脚本异常为 0。该检查与此前逐项文案回归互补，不等同于外部翻译审校。

## 环境恢复

- 起初仅前端运行。启动原有 IPFS 0.32.1、Oracle 5050 和网关 5051，未改业务配置或源码。
- Docker Desktop 遇到 Windows AF_UNIX 残留 socket 错误。停止相关进程后，仅清除报错的零字节运行 socket，并恢复默认 WSL 发行版集成。原设置私密备份：`/tmp/caac-docker-settings-before-live-tests.json`。
- Docker Engine 29.8.0 恢复后启动原有 CA、orderer 和两个 peer，确认通道 `mychannel`、链码 `caac 1.0`、sequence 1。未使用 `--fresh`，未重建通道、重部署链码或删除账本。
- 调试时触发原有每 IP 每小时 5 次注册限流，实际返回 429。为完成完整批次，重启了本次启动的网关实例，没有改变限流规则。
- 初轮失败来自服务未恢复、测试误把 IPFS 密文当明文、断言期待英文 PERMIT 而界面显示中文、用例未考虑动态阈值和历史信任。已修正环境/测试，最终 13 组通过；没有调整后端业务规则使测试通过。
- `/bench/*` 是项目原有开发演示通道，不计入真实业务联调证据。场景页及组件参考页继续保持其演示/说明用途。

## 实际执行命令

```bash
# 在网关、Oracle 两个模块目录分别执行
mvn -q test

# 在 frontend/caac-website 执行
npm run check
npm run build
npm test
node --check tests/live/backend.test.mjs

# 从项目根目录加载现有私密环境后执行真实测试
source ./caac-env.sh
cd frontend/caac-website
CAAC_LIVE_TEST=1 PLAYWRIGHT_BROWSERS_PATH=/tmp/caac-playwright \
  FONTCONFIG_FILE=/tmp/caac-fonts.conf node tests/live/backend.test.mjs
```

新增 `npm run test:live` 是上述真实脚本的便捷入口。真实测试默认不进入 `npm test`，需要显式启用。每轮创建两个测试账号、两个文件，调整一个测试账号权限，并执行清理。连续复跑应注意注册限流；外部验证码/邮件验证开启时，本地配置的结果不可直接套用于该部署。

| 检查 | 本次结果 |
| --- | --- |
| 网关 Maven 测试 | 19 项通过 |
| Oracle Maven 测试 | 当前源测试 1 项通过；旧日期遗留 XML 不计入本次 |
| 前端检查 | 36 个应用 JS、8 个路由结构通过 |
| 生产构建 | Vite 6.4.4 构建通过 |
| 前端单元测试 | 57/57 通过 |
| 真实联调 | 13/13 组通过 |
| 后端基线 | 139 个已记录代码/配置文件未变化；排除测试/构建产物 |

## 清理与验证限制

- 原接口已删除调试及最终批次创建的账号和文件。真实列表恢复为 3 个账号、6 个文件，无 `uitest_` 账号或文件；待审批文件 0、活动文件会话 0。
- 已从 IPFS 移除 8 个本次调试/最终批次产生的密文 pin，仅操作启动日志能够证明属于测试上传的 CID。原有 pin 保留，未运行全局垃圾回收。脚本已补充自己产生的 pin 清理，与本次独立执行的清理采用同一真实 API。
- 后端没有删除个人介绍、消息及加密密钥条目的现有接口，这些测试残留和审计记录保留，不直接编辑业务持久化文件。不可变链上收据也保留。
- 邮件、短信和 hCaptcha 外部服务未测试。本地关闭邮箱验证/验证码；TOTP 使用真实算法完成全部流程。
- 未执行压力/攻击测试、真实 Safari/iOS/Firefox 测试或生产部署。浏览器使用本地 Chromium。

证据：`live/results.json`、`live/chain-receipts.json`、`live/cleanup-verification.json`、`live/ipfs-cleanup.json`。真实页面截图在 `live/`；截图含本地真实数据，仅作项目内部验收记录。
