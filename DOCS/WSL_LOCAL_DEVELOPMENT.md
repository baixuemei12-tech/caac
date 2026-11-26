# CAAC 在 WSL 的本地部署与二次开发指南

更新日期：2026-09-16。适用工程：`D:\Project\caac` 的 Linux 副本 `/home/xm/projects/caac`。所有 Linux 命令均在 **Ubuntu-24.04 或 VS Code 的 WSL 终端**执行，Windows 命令会特别标明。

## 1. 本机检查结果

以下是实际只读检查结果，而不是安装完成的假设。

| 项目 | 当前结果 | 部署判断 |
| --- | --- | --- |
| Windows / WSL | Windows build 26200；WSL 2.7.14.0；Ubuntu-24.04 的登录用户为 `xm` | WSL 已可用 |
| Ubuntu 用户 | `xm` 属于 `sudo` 组 | 可安装依赖 |
| Ubuntu 资源 | WSL 可见 20 个处理器、约 15.5 GiB 内存；Linux 虚拟磁盘显示约 950 GiB 可用 | 内存基本满足开发；虚拟磁盘可用量不代表 Windows 宿主盘剩余容量 |
| VS Code | Windows 版 1.137.0；Ubuntu 能找到 `code` 命令 | 可从 WSL 打开项目；若再次断连，参照第 8 节 |
| 工程副本 | `/home/xm/projects/caac` 内有 `README.md`、`start.sh`、`backend`、`frontend` | Linux 工作目录已就位 |
| Java / Maven | OpenJDK 21.0.12；Maven 3.9.16 | 满足两个 Maven 工程的 Java 17 编译要求 |
| Node / npm | Node 24.21.0；npm 11.19.0 | 可先使用；遇到旧依赖兼容问题时切换 Node 22 |
| Fabric CLI | `peer` 2.5.12，`linux/amd64` | 工程自带二进制可运行 |
| Docker Desktop | WSL 集成已开启；Ubuntu 的 Docker Client/Server 均为 29.8.0，Compose 为 5.5.1 | Docker 已可用；项目使用独立匿名配置拉取公开镜像 |
| IPFS | Ubuntu 全局 `ipfs` 为 0.43.0；工程内 `.local/bin/ipfs` 已安装为 0.32.1 | `start.sh` 会使用工程固定版本 |
| 构建及配置 | Oracle、Gateway、链码和前端均已构建；WSL 私有 `caac-env.sh` 权限为 600 | `start.sh` 已成功并通过幂等重跑 |
| 版本管理 | Linux 副本没有 `.git` | 开始改代码前建立私有版本历史 |

当前系统已启动：Fabric 网络、`mychannel`、`caac` 链码、IPFS、Oracle、Gateway 和 Vite 均在运行。前端、Gateway 与 IPFS API 的 HTTP 检查均返回 200。

### 1.1 已执行的源码基线验证

| 模块 | 实际命令与结果 | 结论 |
| --- | --- | --- |
| 前端 | `npm ci`、`npm test`、`npm run build`；57 个测试全部通过，生产构建成功 | 可继续开发；npm 同时报告 1 个 moderate、3 个 high 依赖漏洞，应逐项审查，不要直接执行 `npm audit fix --force` |
| Gateway | `./mvnw package`；19 个测试全部通过，约 20 MiB 启动 JAR 已生成 | 当前测试和打包基线正常 |
| Oracle | 修复两个测试配置问题后执行 `./mvnw package`；1 个当前测试通过，约 50 MiB 启动 JAR 已生成 | 当前测试和打包基线正常；修复记录见第 5.1 节 |
| 链码 | 使用系统 Gradle 9.1.0 执行 `check installDist`，构建成功；链码 1.0/sequence 1 已提交到 `mychannel` | 3 条 Checkstyle 问题因工程设置 `ignoreFailures=true` 未阻断构建，后续开发应修正 |
| 完整系统 | `bash start.sh` 成功；再次执行能识别全部已运行组件 | 5001、5050、5051、5173 和 8080 均监听；前端、Gateway health、IPFS API 返回 200 |

## 2. 工程组成与运行关系

```text
浏览器 → Vite :5173 → /api 代理 → Gateway :5051
                                  ├→ Oracle :5050 → Fabric peer :7051 → caac Java 链码
                                  └→ IPFS API :5001 / Gateway :8080
```

| 模块 | 当前目录 | 关键入口 | 修改后验证 |
| --- | --- | --- | --- |
| Fabric 测试网络 | `backend/fabric-samples/test-network` | `network.sh`、`compose/` | 容器状态、链码提交状态 |
| 访问控制链码 | `backend/fabric-samples/caac-chaincode` | `src/main/java/org/example/caac/CAACContract.java` | Gradle 检查并重新部署链码 |
| Oracle | `backend/caac-oracle` | `FabricConfig.java`、`CAACService.java`、`AccessController.java` | Maven 测试、访问决策联调 |
| Gateway | `backend/caac-gateway` | `GatewayApplication.java`、`AuthController.java`、`FileAccessController.java` | Maven 测试、健康检查及 API 联调 |
| 前端 | **外层** `frontend/caac-website` | `package.json`、`vite.config.js`、`js/`、页面 HTML | `npm test`、`npm run build`、浏览器调试 |

前端目录中还有一个 `caac-website/caac-website` 同名子目录；根启动脚本指向**外层**。项目的旧 `BACKEND_DEPLOYMENT.md` 采用 `/opt/caac` 固定部署布局，不能直接套用到当前 WSL 工作目录。根目录 `README.md` 的 Java 17、Spring Boot 3.2 和默认管理员密码描述也与当前部分代码不一致：Oracle 的 `pom.xml` 已是 Spring Boot 3.5.11，Gateway 仍是 3.2.0；管理员首次启动必须由 `CAAC_INITIAL_ADMIN_PASSWORD` 提供强密码。

## 3. Docker Desktop → Ubuntu 连接（已完成）

在 **Windows 的 Docker Desktop** 打开 `Settings → General`，确认启用 WSL 2 engine；然后打开 `Settings → Resources → WSL Integration`，为 `Ubuntu-24.04` 开启集成并应用设置。确认 Docker Desktop 使用 **Linux containers**。不要为了这个工程在 Ubuntu 中另装一套 Docker Engine，否则容易让两个 Docker 环境混用。

关闭并重新打开 Ubuntu 终端后验证：

```bash
docker version
docker compose version
docker ps
```

三条命令都成功后再继续。若第一条仍为 `command not found`，优先核对集成开关及 Docker Desktop 是否启动；若能看到 Docker Client 但不能连接 Server，核对 Docker Desktop 的 engine 状态。当前 WSL 版本高于 [Docker Desktop 的最低 WSL 要求](https://docs.docker.com/desktop/setup/install/windows-install/)。Docker 的 [WSL 集成说明](https://docs.docker.com/desktop/features/wsl/use-wsl/)给出了上述设置位置。

## 4. 固定 Fabric、IPFS 与项目配置

### 4.1 Fabric 镜像与现有 CLI 版本对齐

工程内 Fabric CLI 是 **2.5.12**。Docker Engine 29 与 Fabric 2.5.14 及更早 peer 存在已确认的链码构建兼容问题，因此本机实际运行 peer/orderer **2.5.15**，该版本包含 Docker 29+ 修复；CA 固定为 **1.5.15**。[Fabric 2.5.15 发布说明](https://github.com/hyperledger/fabric/releases/tag/v2.5.15)列出了该修复。测试网络的 Compose 文件已改为这些明确版本，不再依赖 `latest`。如需重新下载完整工具集，可从工程外部执行：

```bash
mkdir -p ~/downloads/caac-fabric
cd ~/downloads/caac-fabric
curl -fsSLO https://raw.githubusercontent.com/hyperledger/fabric/main/scripts/install-fabric.sh
chmod +x install-fabric.sh
./install-fabric.sh --fabric-version 2.5.15 --ca-version 1.5.15 docker
docker run --rm hyperledger/fabric-peer:latest peer version
docker run --rm hyperledger/fabric-ca:latest fabric-ca-client version
```

如脚本或镜像仓库不再提供这些固定版本，先停止在这里，不要以其他 `latest` 版本继续部署；对齐项目 CLI、CA 和镜像后再运行。Fabric [官方安装说明](https://hyperledger-fabric.readthedocs.io/en/latest/install.html)支持用参数指定版本。

### 4.2 将工程附带的 Kubo 0.32.1 安装到启动脚本要求的位置

Ubuntu 全局 Kubo 是 0.43.0，但 `start.sh` 明确寻找项目内 `.local/bin/ipfs`。工程已有 `env/kubo_v0.32.1_linux-amd64.tar.gz`：

```bash
cd /home/xm/projects/caac
mkdir -p .local/bin
tar -xzf env/kubo_v0.32.1_linux-amd64.tar.gz \
  -C .local/bin --strip-components=1 kubo/ipfs
chmod +x .local/bin/ipfs
.local/bin/ipfs version
```

应显示 `0.32.1`。`.local/` 是本地运行目录，项目的 `.gitignore` 已将其忽略。

### 4.3 创建私有的 `caac-env.sh`

本次已在 WSL 副本生成该文件：管理员初始密码为随机强密码，两把 HMAC key 均为独立的 64 位十六进制值，文件权限为 `600`。具体值没有复制到 Windows 文档，也不会显示在终端检查输出中。需要登录时，在 WSL 的 VS Code 中打开 `/home/xm/projects/caac/caac-env.sh` 查看或改成自己的强密码；它是 CAAC 应用管理员密码，不是 Ubuntu 用户 `xm` 的密码。

如以后删除配置或重新克隆项目，再按以下步骤重建：

```bash
cd /home/xm/projects/caac
cp caac-env.sh.example caac-env.sh
openssl rand -hex 32
openssl rand -hex 32
code caac-env.sh
```

将两次随机输出分别填入**固定的** Oracle 与 Audit HMAC key。至少把模板中的对应行改为以下本地值，其中密码与 key 使用自己的真实值：

```bash
export CAAC_BASE_URL='http://127.0.0.1:5051'
export CAAC_INITIAL_ADMIN_PASSWORD='自己设置的强密码'
export CAAC_IPFS_API_URL='http://127.0.0.1:5001'
export CAAC_IPFS_GATEWAY_URL='http://127.0.0.1:8080/ipfs'
export IPFS_PATH="$HOME/projects/caac/.local/ipfs-repo"
export CAAC_ORACLE_HMAC_KEY='第一次生成的64位十六进制值'
export CAAC_AUDIT_HMAC_KEY='第二次生成的64位十六进制值'
export CAAC_FABRIC_CRYPTO_PATH="$HOME/projects/caac/backend/fabric-samples/test-network/organizations/peerOrganizations/org1.example.com"
export CAAC_CORS_ALLOWED_ORIGINS='http://127.0.0.1:5173,http://localhost:5173'
export CAAC_FRONTEND_LOGIN_URL='http://127.0.0.1:5173/login.html'
export CAAC_EMAIL_VERIFICATION_ENABLED=false
export CAAC_CAPTCHA_ENABLED=false
```

模板中原有的 SMTP 和 hCaptcha 占位值可以保留，本地首次联调禁用对应流程。不要把两把 key 写成每次 `source` 都会重新生成的命令；Gateway 与 Oracle 必须共用同一把 Oracle key。首次管理员密码至少 8 位，并同时包含大写、小写、数字和符号，不能使用 README 中过时的默认值。`caac-env.sh` 已被忽略，仍须像密码一样保护它。

## 5. 构建与首次部署

从项目内 Linux 副本运行；**每一步成功后再执行下一步**。Java 21 满足源码的 Java 17 要求，Maven wrapper 也包含在两个工程内。前端的 Node 24 可以先试，若 `npm ci` 出现 Node 兼容报错，使用 nvm 切到 Node 22 再重试。

### 5.1 Oracle 的两个测试配置修复记录（已完成）

首次实测时 Oracle 主代码能编译，但测试阶段有两个工程配置问题；本次已在 Windows 与 WSL 两份工程中同步修复：

1. 已删除旧包 `com.example.demo` 残留的重复上下文测试 `src/test/java/org/example/demo/DemoApplicationTests.java`，保留 `org.example.oracle.OracleApplicationTests`。
2. `OracleApplicationTests` 虽然用 mock 替代了 `Gateway`，Spring 在创建上下文前仍会解析 `fabric.cryptoPath=${CAAC_FABRIC_CRYPTO_PATH}`。测试注解的 `properties` 已补入仅供测试解析的值：

```java
@SpringBootTest(
        classes = OracleApplication.class,
        properties = {
                "oracle.hmac.key=test-hmac-key",
                "fabric.cryptoPath=/tmp/caac-test-crypto"
        }
)
```

修复后 `./mvnw test` 和 `./mvnw package` 均已成功。这里的 `/tmp/caac-test-crypto` 不用于真实部署；真实运行仍从 `caac-env.sh` 读取 Fabric 证书目录。

### 5.2 依次构建四个模块

```bash
cd /home/xm/projects/caac/backend/caac-oracle
./mvnw test
./mvnw package
```

```bash
cd /home/xm/projects/caac/backend/caac-gateway
./mvnw test
./mvnw package
```

```bash
cd /home/xm/projects/caac/backend/fabric-samples/caac-chaincode
./gradlew installDist
```

```bash
cd /home/xm/projects/caac/frontend/caac-website
npm ci
npm test
npm run build
```

`installDist` 在当前 `build.gradle` 中依赖 `check`；其检查包含覆盖率要求，部署链码时 `network.sh` 会再次调用 `installDist`。若链码检查失败，先查看 Gradle 的具体失败项，不要直接跳过检查并尝试部署。Java 及 Gradle 的首次构建会下载依赖；若网络或代理报错，先解决依赖下载，不要将下载失败当作源码编译失败。npm 审计报告需要结合实际依赖树处理，升级后重新运行 57 个前端测试和生产构建。

本机的 Gradle Wrapper 下载受 WSL 网络影响而超时，但系统已经安装相同版本的 Gradle 9.1.0。链码已通过 `gradle --no-daemon check installDist` 构建成功；`test-network/scripts/packageCC.sh` 已改为优先使用系统 Gradle，只有系统未安装时才回退到 Wrapper。

构建完成后检查根脚本要求的产物：

```bash
cd /home/xm/projects/caac
ls -l backend/caac-oracle/target/demo-0.0.1-SNAPSHOT.jar
ls -l backend/caac-gateway/target/caac-gateway-1.0-SNAPSHOT.jar
ls -l backend/fabric-samples/caac-chaincode/build/libs/caac-1.0-SNAPSHOT.jar
test -d frontend/caac-website/node_modules
```

确认 `docker ps` 已成功，再启动全部服务：

```bash
cd /home/xm/projects/caac
bash start.sh
```

它会按 **Fabric 网络和链码 → 离线 IPFS → Oracle → Gateway → Vite** 的顺序运行，并把日志放到 `logs/{fabric,ipfs,oracle,gateway,frontend}.log`。`start.sh` 的 `--fresh` 会拆掉已有 Fabric 网络后重新创建；日常改代码不要使用它。启动完成后验证：

```bash
docker ps
curl -i http://127.0.0.1:5051/api/files/health
curl -I http://127.0.0.1:5173/
```

Windows 浏览器打开 `http://127.0.0.1:5173/`。Vite 的 `/api` 代理目标是 `127.0.0.1:5051`，所以前端联调优先走 5173 的同源入口。`bash stop.sh` 停止前端、Gateway、Oracle 和 IPFS，但保留 Fabric 容器；`bash stop.sh --purge` 会移除测试网络及账本数据，只在确实需要清空环境时使用。

## 6. VS Code 中断点调试

在 Ubuntu 执行 `cd /home/xm/projects/caac && code .`，确保 VS Code 左下角是 `WSL: Ubuntu-24.04`。在这个窗口安装 **Extension Pack for Java** 到 WSL。其新终端应直接运行 Ubuntu shell；参见 [VS Code WSL 文档](https://code.visualstudio.com/docs/remote/wsl)。

`start.sh` 以独立 Java 包启动两个服务。初次联调时，可在 `.vscode/launch.json` 放入以下调试配置，启动全部服务后用 Java 进程选择器附加到 Oracle 或 Gateway；前端使用 VS Code 的浏览器调试：

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "附加到 CAAC Java 进程",
      "type": "java",
      "request": "attach",
      "processId": "${command:PickJavaProcess}"
    },
    {
      "name": "调试 CAAC 前端",
      "type": "editor-browser",
      "request": "launch",
      "url": "http://127.0.0.1:5173/",
      "webRoot": "${workspaceFolder}/frontend/caac-website"
    }
  ]
}
```

在 Java 源码行号旁单击设置断点，按 F5 选附加配置，再选对应 JAR 进程。前端应先保持 Vite 运行，再选浏览器配置并在 `frontend/caac-website/js/` 下设置断点。VS Code 官方说明了 [Java 进程附加](https://code.visualstudio.com/docs/java/java-debugging)和 [浏览器调试](https://code.visualstudio.com/docs/nodejs/browser-debugging)。如果附加后断点不命中，确认运行的 JAR 是最新构建产物，并检查 VS Code 是否导入两个 Maven 工程；必要时重启改动的 Java 服务。修改 Java 代码后，重新构建并重启对应服务才会稳定生效；前端 Vite 通常会即时刷新。

## 7. 二次开发的入口与变更流程

### 7.1 按功能找代码

| 要修改的行为 | 先读这些文件 | 需要同时关注 |
| --- | --- | --- |
| 页面或 API 调用 | `frontend/caac-website/js/common.js`、目标页面 JS、`vite.config.js` | `/api` 的 Vite 代理、Gateway 返回结构 |
| 登录、用户和管理员 | Gateway 的 `AuthController.java`、`UserService.java`、`SecurityUtils.java` | BCrypt、CSRF、Cookie、首次管理员密码、`data/users.dat` |
| 文件上传、下载与权限 | Gateway 的 `FileAccessController.java`、`IpfsService.java`、`ContextResolverService.java` | IPFS API、Oracle 请求参数、审计记录 |
| 访问决策 | Gateway 的 `OracleClient.java` → Oracle 的 `AccessController.java`、`CAACService.java` → 链码 `CAACContract.java` | HMAC 签名、Fabric 通道 `mychannel`、链码名 `caac` |
| 会话撤销与风险预算 | Gateway 的 `SessionManager.java`、`RevocationScheduler.java`、`RiskBudgetService.java` | 长连接/SSE、后台定时任务 |
| Fabric 证书和连接 | Oracle 的 `FabricConfig.java`、`application.properties` | Org1 的 User1 证书、peer 7051、链码是否已提交 |

访问决策的端到端路径是：浏览器请求 Gateway → Gateway 收集上下文、给 Oracle 请求加 HMAC → Oracle 使用 Fabric Gateway 调用链码 → 链码返回决策 → Gateway 处理会话、IPFS 和审计。改变字段名或算法参数时，必须同步检查前端请求、Gateway `AccessRequest`、`OracleClient`、Oracle `AccessController`/`CAACService` 和链码方法签名。

### 7.2 一次变更的建议顺序

1. 在 Linux 副本中保存变更前状态；当前项目没有 `.git`，建议先建立**私有** Git 仓库或保存备份。检查 `.gitignore`，确保 `caac-env.sh`、运行数据、JAR、`node_modules` 不进入版本历史。
2. 明确变更边界：前端、Gateway、Oracle、链码中哪些模块需要改；涉及 API 合同或签名时从调用链两端一起改。
3. 先运行相关模块的现有测试，再新增能验证行为的测试。前端是 `npm test`，Gateway/Oracle 是 `./mvnw test`，链码是 `./gradlew check`。
4. 前端改动用 Vite 和浏览器断点验证；Java 改动重新 `package`、重启相关服务并附加断点；链码改动按 Fabric 生命周期重新部署新版本/序列，不能只替换 Java 源文件。
5. 用一个真实访问请求验证决定、会话、文件读取及审计；检查日志里是否出现签名错误、Fabric 连接错误或 IPFS 错误。

Fabric 链码的版本/序列升级会改变网络生命周期状态。`start.sh` 只检查 `caac` 是否已提交；一旦已提交，单纯再次运行 `start.sh` **不会发布新链码代码**。链码变更需要依照 [Fabric 测试网络及生命周期文档](https://hyperledger-fabric.readthedocs.io/en/latest/test_network.html)升级版本和 sequence；保留或清空旧账本应由测试目标决定。

### 7.3 数据与密钥边界

Gateway 从其运行目录的 `data/` 读写本地文件，例如 `users.dat`；项目根脚本先切到 `backend/caac-gateway` 再启动 Gateway，因此从另一个目录手工运行 JAR 会改变数据落盘位置。IPFS 仓库由 `IPFS_PATH` 指定；Fabric 账本保存在测试网络的 Docker 状态中。二次开发时不要提交密码、HMAC key、用户数据库或 IPFS 数据。若只是调试而需要重置账号，先备份相关数据，避免把网络清空与密码重置混为一项操作。

## 8. 常见问题定位

| 现象 | 优先检查 |
| --- | --- |
| `docker: command not found` | Docker Desktop 的 Ubuntu-24.04 WSL Integration；重新打开 Ubuntu 终端 |
| `Cannot connect to Docker daemon` | Docker Desktop engine 是否启动；`docker ps`；WSL socket 是否存在 |
| Fabric CLI/image 版本不一致 | `peer version` 与 `docker run --rm hyperledger/fabric-peer:latest peer version`；CA 版本也应对齐 |
| 链码编译或部署失败 | `./gradlew installDist` 的 `check` 输出；`logs/fabric.log`；Gradle 依赖下载情况 |
| 链码安装出现 Docker socket `broken pipe` | Docker 29 与旧 Fabric peer 的已知兼容问题；本项目已固定 peer/orderer 2.5.15，不要改回 2.5.14 或更早版本 |
| Gradle 9.1.0 下载超时 | 先确认 WSL 可稳定访问 `https://services.gradle.org`；本工程已把 Wrapper 超时提高到 60 秒；网络恢复后重新运行 `./gradlew check` |
| IPFS 5001 没启动 | `.local/bin/ipfs version`、`IPFS_PATH`、`logs/ipfs.log`；不要误用全局 0.43.0 |
| Oracle 无法启动 | `logs/oracle.log`；`CAAC_FABRIC_CRYPTO_PATH` 是否指向网络生成的 Org1；Fabric peer 是否可达 |
| Gateway 无法启动 | `logs/gateway.log`；管理员强密码、两把 HMAC key、Oracle 5050、IPFS 5001 |
| 5173 页面能打开但 API 失败 | `vite.config.js` 中 `/api` 代理、Gateway 5051、浏览器网络请求 |
| VS Code WSL 远程连接断开 | VS Code 的 `WSL: Open Log`；先解决扩展服务错误，再处理工程问题 |
| Codex IDE 登录返回地区 `403` | 这是 OpenAI 登录服务响应，不影响 Java/Node/Fabric 本地部署；联系相应账户/网络管理员核查 |

WSL 启动时的 `localhost` 代理提醒意味着 Windows 与 Ubuntu 的代理配置不一定一致。依赖下载报错时分别核对 Ubuntu、Docker Desktop 和浏览器的网络路径；不要凭提醒推断某个源码模块有问题。

## 9. 验收标准与本次工作的边界

本地部署完成应同时满足：Ubuntu 中 `docker ps` 成功；四个构建产物/依赖存在；`bash start.sh` 返回成功；Fabric 的 `caac` 链码已提交在 `mychannel`；5001、5050、5051、5173 端口可达；Windows 浏览器能走 5173 完成一次真实 API 请求；VS Code 在 WSL 中能分别命中 Java 与前端断点。

本次部署已经完成：Docker Desktop 已映射进 Ubuntu；Fabric 2.5.15 网络与 CA 1.5.15 正常运行；`caac` 链码已提交到 `mychannel`；IPFS、Oracle、Gateway 和 Vite 均已启动；HTTP 健康检查通过；再次执行 `bash start.sh` 返回成功。工程在 Windows 与 WSL 中各有一份副本，二次开发以 `/home/xm/projects/caac` 为准。Microsoft 的 [WSL 文件系统建议](https://learn.microsoft.com/en-us/windows/wsl/filesystems)也推荐 Linux 工具在 Linux 文件系统工作。
