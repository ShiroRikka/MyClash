# Mihomo (Clash Meta) 覆写脚本

官方策略组全家桶：手动选择 / 自动选择(url-test) / 自动回退(fallback) / 负载均衡(load-balance)，顶层「节点选择」手动切换策略；各策略组用 `include-all-proxies` 自动收全部节点。另保留节点内核兼容性白名单过滤 + DNS/规则/嗅探配置。
**当前版本：v4.46**

---

## 快速开始

### 在 Clash Verge / Mihomo Party 中使用

1. 打开设置 → **拓展脚本** / **Script**
2. 粘贴 `ShiroRikka.js` 的完整代码
3. 重启应用，拉取覆写生效

### 在其他客户端中使用

将脚本 URL 添加到 `mihomo.yaml`：

```yaml
script:
  code:
    !import https://raw.githubusercontent.com/ShiroRikka/MyClash/main/ShiroRikka.js
```

---

## 分组架构

```
GLOBAL (内置, select)  ← 内核自动生成，填充所有策略组和节点
│
├─ 节点选择 (select)          ← 顶层入口，rules/DNS 回源指向这里，手动切换策略
│   ├─ 手动选择 (select, include-all-proxies)        ← 手动挑节点
│   ├─ 自动选择 (url-test, include-all-proxies)      ← 自动选延迟最低（tolerance 50ms）
│   ├─ 自动回退 (fallback, include-all-proxies)      ← 按顺序挑第一个可用节点
│   ├─ 负载均衡 (load-balance, include-all-proxies)  ← round-robin 轮询
│   └─ DIRECT
```

### 分组说明

| 分组 | 类型 | 说明 |
|------|------|------|
| **节点选择** | `select` | 顶层入口，成员为四个策略组 + DIRECT，rules/DNS 全部指向它 |
| **手动选择** | `select` | 手动挑节点 |
| **自动选择** | `url-test` | 定时测速选延迟最低节点，tolerance 50ms 防抖动 |
| **自动回退** | `fallback` | 按节点顺序选第一个可用者，稳定优先 |
| **负载均衡** | `load-balance` | round-robin 轮询分发（可改 consistent-hashing / sticky-sessions） |
| **GLOBAL** | 内置 | 内核自动生成（见官方文档 [built-in.md](https://wiki.metacubex.one/config/proxy-groups/built-in/)），填充所有策略组和节点，供 `mode: global` 使用 |

> **include-all-proxies**：官方字段，自动引入全部出站代理（按名称排序），脚本无需枚举节点名。
> **为什么策略组里没有 GLOBAL**：内核实测自定义组的 `proxies` 不能引用 GLOBAL（报 `'GLOBAL' not found`），GLOBAL 只能作为内置组独立存在。

---

## 节点过滤（内核兼容性白名单）

脚本不再按协议分组，但仍按 **Mihomo 内核实际识别的 `type` 白名单**过滤节点（v1.19.33 实测）。白名单外的类型会让内核报 `unsupport proxy type`、拒绝整份配置，因此直接静默丢弃：

| 保留的 `proxy.type` | 说明 |
|---------------------|------|
| `hysteria2` / `hysteria` / `tuic` / `masque` / `anytls` / `vless` / `vmess` / `ss` / `ssr` / `snell` / `socks5` / `http` / `shadowquic` / `wireguard` / `mieru` / `trojan` / `ssh` | 内核识别，原样透传 |
| `socks` | 改写为 `socks5` 后透传（内核只认 `socks5`） |
| 其余（`naive` / `naiveproxy` / `tls` / `hy2` / `shadowsocks` / `sockss` / `easytier` / `tailscale` / `openvpn` / `sudoku` / `trusttunnel` / `zerotier` / `direct` / `dns` 等） | 静默丢弃 |

> ⚠️ **NaïveProxy**（v4.40，内核不支持）与 **TLS**（v4.43，内核报 `unsupport proxy type: tls`）已整类移除，保留只会让内核拒绝整份配置。新增别名前先用 `mihomo -t` 验证（见 AGENTS.md）。

---

## 路由规则

脚本使用 **Loyalsoldier/v2ray-rules-dat** 的 geosite.dat/geoip.dat，通过 GEOSITE/GEOIP 内置规则直接引用（无需 RULE-SET 和 rule-providers）：

```yaml
# 广告拦截（最优先）
GEOSITE,category-ads-all,REJECT

# 私有域名直连
GEOSITE,private,DIRECT

# 国内域名直连（Loyalsoldier 增强版 CN，含 apple-cn/google-cn/tld-cn 等）
GEOSITE,CN,DIRECT

# 国外域名走代理（含 GFW、Google、Telegram 等）
GEOSITE,geolocation-!cn,节点选择

# IP 规则
GEOIP,private,DIRECT,no-resolve
GEOIP,CN,DIRECT,no-resolve
GEOIP,telegram,节点选择,no-resolve

# 兜底 → 节点选择（在面板中切换其所选策略）
MATCH,节点选择
```

### 规则说明

| 规则 | 类型 | 用途 | 来源 |
|------|------|------|------|
| `category-ads-all` | geosite | 广告/追踪域名（含 EasyList + AdGuard + Peter Lowe 等多源合并） | Loyalsoldier 增强 |
| `private` | geosite | 内网/私有域名 | 上游 v2fly |
| `cn` | geosite | 国内域名（含 apple-cn/google-cn/tld-cn/category-games@cn 等） | Loyalsoldier 增强 |
| `geolocation-!cn` | geosite | 非中国域名（含 GFW/Google/Telegram 等） | 上游 v2fly |
| `geoip:private` | geoip | 内网 IP 段 | 上游 |
| `geoip:cn` | geoip | 中国 IP 段（IPv4: china-operator-ip, IPv6: china-operator-ip） | Loyalsoldier 增强 |
| `geoip:telegram` | geoip | Telegram IP 段 | Loyalsoldier 增强 |

> 数据源：`https://github.com/MetaCubeX/meta-rules-dat`
> 自动构建：GitHub Actions 每天北京时间 06:00 更新（MetaCubeX/meta-rules-dat）

---

## DNS 配置

```yaml
dns:
  enable: true
  ipv6: true
  listen: :1053
  cache-algorithm: arc
  enhanced-mode: fake-ip
  fake-ip-range: 198.18.0.1/16
  fake-ip-range6: fdfe:dcba:9876::1/64
  fake-ip-filter:
    - "geosite:connectivity-check"  # 覆盖所有平台连通性检测（Windows/Android/Apple/KDE 等）
    - "geosite:private"             # 私有域名放行

  # 代理服务器 DNS（走 DIRECT 避免死循环）
  proxy-server-nameserver:
    - https://dns.alidns.com/dns-query#DIRECT
    - https://dns.doh.pub/dns-query#DIRECT

  default-nameserver: [223.5.5.5, 119.29.29.29]

  # 国内域名 DNS（直连，纯净快速）
  nameserver:
    - https://dns.alidns.com/dns-query
    - https://dns.doh.pub/dns-query

  # GFW 域名 DNS（通过代理防污染）
  nameserver-policy:
    "geosite:gfw":
      - https://dns.cloudflare.com/dns-query#节点选择
      - https://dns.google/dns-query#节点选择

  # 非国内域名 DNS（通过代理防污染）
  fallback:
    - https://dns.cloudflare.com/dns-query#节点选择
    - https://dns.google/dns-query#节点选择

  fallback-filter:
    geoip: true
    geoip-code: CN
    ipcidr:
      - 240.0.0.0/4      # 组播地址
      - 0.0.0.0/32       # 非法地址
      - 127.0.0.0/8      # 回环地址
      - 100.64.0.0/10    # CGNAT 地址

  # 直连流量 DNS（使用纯净 DoH，减少劫持）
  direct-nameserver:
    - https://dns.alidns.com/dns-query#DIRECT
    - https://dns.doh.pub/dns-query#DIRECT
```

### Hosts 映射

```yaml
hosts:
  "dns.alidns.com": [223.5.5.5, 223.6.6.6]      # 固定阿里 DNS IP
  "dns.doh.pub": [1.12.12.12, 120.53.53.53]     # 固定腾讯 DNS IP（规范名，避免 302 跳转）
  "doh.pub": [1.12.12.12, 120.53.53.53]         # 兼容旧域名
  "dns.cloudflare.com": [1.1.1.1, 1.0.0.1]       # 固定 Cloudflare DNS IP
  "dns.google": [8.8.8.8, 8.8.4.4]               # 固定 Google DNS IP
  "services.googleapis.cn": "services.googleapis.com"  # Google 服务正确解析（域名重定向，值必须是字符串）
  "+.mcdn.bilivideo.com": [0.0.0.0]               # 屏蔽 B 站 PCDN
  "+.mcdn.bilivideo.cn": [0.0.0.0]                # 屏蔽 B 站 PCDN
```

---

## 本地测试

```bash
npm install
npm test    # 运行回归测试（内存加载 ShiroRikka.js，节点过滤 + 策略组结构验证）
```

准备测试配置 `Proxies.yaml`（需含 `proxies` 数组，每个节点需 `type` 和 `name` 字段）：

```yaml
proxies:
  - name: "🇭🇰 HK Hysteria2"
    type: hysteria2
    server: example.com
    port: 443
  - name: "🇯🇵 JP Masque"
    type: masque
    server: example.jp
    port: 443
```

运行：

```bash
node -e "
  const yaml = require('js-yaml'), fs = require('fs');
  const c = yaml.load(fs.readFileSync('Proxies.yaml', 'utf8'));
  console.log(yaml.dump(require('./ShiroRikka.js').main(c)))
" > processed_config.yaml
```

---

## 项目结构

```
MyClash/
├── ShiroRikka.js    # 主脚本 (v4.46) — 官方策略组全家桶 + 内核兼容性白名单 + GEOSITE/GEOIP 内置规则
├── README.md        # 本文档
├── AGENTS.md        # 开发规范与注意事项
└── package.json     # 项目依赖
```

---

## License

GPL-3.0
