# AGENTS.md

## ⚠️ 关键约束

- **禁止添加 `module.exports`** — 某些客户端不支持，会导致运行时错误。测试时临时添加，测试后立即删除。
- **不得引入任何其他 npm 包** — `js-yaml` 仅用于本地测试，不写入脚本。
- **`*.yaml` 被 gitignore** — 测试文件（如 `Proxies.yaml`）不会意外提交。`package-lock.json` 同样被忽略（`.gitignore:6`），`npm install` 不会产生版本化变更。

## 本地测试

创建 `Proxies.yaml`（需含 `proxies` 数组，每节点有 `type`、`name`）：
```bash
npm install
node -e "const yaml=require('js-yaml'),fs=require('fs'); const c=yaml.load(fs.readFileSync('Proxies.yaml','utf8')); console.log(yaml.dump(require('./ShiroRikka.js').main(c)))" > processed_config.yaml
```
测试前需临时添加 `module.exports = { main }`，测试后删除。`npm test` 运行 `test/main.test.js`（内存加载 + 回归用例，不写源文件）。

## 代码风格

- 注释使用中文；2 空格缩进；无分号
- 模板字符串（反引号），对象键无引号
- CDN 常量使用大写（`CDN`, `CDN_FLAGS` 等）
- 顶部 `// vX.Y` 版本号随修改大小递增，每次必改

## 架构要点（代码中不易直接看出）

- **策略组全家桶 + 顶层切换**：v4.46 起生成 手动选择(select) / 自动选择(url-test) / 自动回退(fallback) / 负载均衡(load-balance) 四个策略组，全部 `include-all-proxies: true` 自动收节点；顶层「节点选择」(select) 成员为这四组 + DIRECT，rules/DNS 回源指向它。GLOBAL 保持内置自动生成（自定义组不能引用 GLOBAL，实测报 `'GLOBAL' not found`）。
- **节点过滤 = 内核兼容性白名单**：`SUPPORTED_TYPES` 只收内核实际识别的 `type`，白名单外（easytier / tailscale / openvpn / naive / tls 等）从 `config.proxies` 彻底删除。文档收录但白名单外的类型属"有意丢弃"，不算 bug。`type: socks` 改写为 `socks5` 后透传（改写后同步更新局部 `type` 变量再入白名单判断）。
- **规则使用 GEOSITE/GEOIP 内置**，不需要 `rule-providers` 配置块。
- **输出始终包含**：DNS（fake-ip + ARC）、Hosts（国内/国外 DNS 固定 IP + B 站 PCDN 屏蔽）、Sniffer（TLS/QUIC/HTTP 嗅探）、规则（白名单模式 8 条）。

## ⚠️ 内核兼容性（Mihomo Meta v1.19.33 实测）

脚本的白名单必须只保留**内核实际识别**的 `type`。保留内核不识别的别名，会让整个 YAML 配置被拒绝（`mihomo -t` 报 `unsupport proxy type`）。

- **不支持的协议整类**：`naiveproxy`（含 `naive` / `naïveproxy` 别名）。文档也未收录，脚本已在 v4.40 移除分组。
- **不支持的别名**：`hy2`（内核只认 `hysteria2`）、`shadowsocks`（内核只认 `ss`）、`sockss` / `socks`（内核只认 `socks5`）。已在 v4.41 移除。
- **socks 改写**：内核只认 `socks5`，`type: socks` 实测被拒（v1.19.33 稳定版与 alpha 均报 `unsupport proxy type: socks`）。脚本 v4.43 起将 `type: socks` 节点改写为 `socks5` 透传，避免整份配置被拒。
- **`tls` 整类移除**：v1.19.33 稳定版与 alpha 均报 `unsupport proxy type: tls`，无等价 type，v4.43 起按 naive 先例整类丢弃。
- **ss 字段名用 `cipher` 而非 `method`**：v1.19.33 实测 `method: aes-256-gcm` 报 `unset fields: cipher`，旧字段名已不被接受（v4.45 起单测 fixture 改用 `cipher`）。
- **新增别名前必须先验证**：用 `mihomo -t` 单独测试该 `type` 是否被接受，不要把文档没写的别名都塞进白名单。

## 内核验证方法

```bash
# 路径：Clash Verge Rev 自带内核（scoop 安装，无需下载）
"C:\Users\shiro\scoop\apps\clash-verge-rev\current\verge-mihomo.exe" -v     # 确认版本
"C:\Users\shiro\scoop\apps\clash-verge-rev\current\verge-mihomo.exe" -t -d <dir> -f <file>
```

- **`-d` 目录需含 geo 数据**：缺了 `-t` 会现场联网下载（geoip 常超时导致误报失败）。可从 `C:\Users\shiro\scoop\persist\clash-verge-rev\` 复制 `geoip.dat` / `geosite.dat` / `Country.mmdb` / `ASN.mmdb` 到测试目录。
- ⚠️ **`-t` 的 exit code 不可信**：失败也返回 0，必须 grep stdout 里的 `test failed` / `unsupport proxy type` / `unset fields`。
- ⚠️ **单测 fixture 必须字段齐全**：缺字段会让 `-t` 报 `unset fields: X` 掩盖真正问题。各类型的必填字段见技能 `mihomo-config-audit` 的 `references/proxy-types.md`。
- **WireGuard / Masque 需要真实 PKCS#8 x25519 密钥**：Node.js `crypto.generateKeyPairSync("x25519")` 生成的密钥内核不认（格式不匹配），单测里跳过这两类即可，过滤逻辑用内存断言覆盖。
- **完整配置必备四段**：`port` / `socks-port` / `proxies` / `rules: ["MATCH,DIRECT"]`，缺任何一段会让 `-t` 报出误导性错误（例如把不支持的 type 误判为"配置结构不完整"）。

## 每次修改后

1. 检查 `README.md` 是否需同步更新
2. 更新版本号注释 `// vX.Y`
3. 确认无 `module.exports` 残留