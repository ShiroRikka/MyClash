// v4.44 — 移除协议分组：节点不再按协议区分，节点选择直接包含全部节点；保留内核兼容性过滤（白名单 + socks 改写）
function main(config) {
  // 参数校验
  if (!config || typeof config !== "object") {
    throw new TypeError("config 必须是对象")
  }
  const allProxies = Array.isArray(config.proxies) ? config.proxies : []

  const validProxies = allProxies.filter(p => p && typeof p.name === "string")

  const CDN = "https://cdn.jsdelivr.net/gh/"
  const CDN_QURE = `${CDN}Koolson/Qure@master/IconSet/Color/`

  // ===== 节点过滤（内核兼容性，非分组用途） =====
  // 白名单 = Mihomo 内核实际识别的 type（v1.19.33 实测）。
  // 白名单外的 type（naive / tls / hy2 / shadowsocks / easytier / tailscale 等）
  // 会让内核报 unsupport proxy type，拒绝整份配置，因此直接丢弃。
  const SUPPORTED_TYPES = new Set([
    "hysteria2", "hysteria", "tuic", "masque", "anytls", "vless", "vmess",
    "ss", "ssr", "snell", "socks5", "http", "shadowquic", "wireguard",
    "mieru", "trojan", "ssh",
  ])

  const matchedProxies = []
  for (const proxy of validProxies) {
    let type = (proxy.type || "").toLowerCase()
    // 内核只认 socks5（v1.19.33 实测拒绝 socks），改写透传避免整份配置被拒
    if (type === "socks") {
      proxy.type = "socks5"
      type = "socks5"
    }
    if (SUPPORTED_TYPES.has(type)) {
      matchedProxies.push(proxy)
    }
    // 白名单外的杂鱼不报错，静默丢弃
  }

  // 用过滤后的节点列表覆盖原始 proxies
  config.proxies = matchedProxies

  config["geodata-mode"] = true
  config["unified-delay"] = true
  config["tcp-concurrent"] = true
  config["ipv6"] = true
  config.profile = {
    "store-selected": true,
    "store-fake-ip": true,
  }
  // 官方源：MetaCubeX/meta-rules-dat（geodata-mode=true 场景用 -lite 变体更精简）
  config["geox-url"] = {
    geoip: "https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/geoip-lite.dat",
    geosite: "https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/geosite.dat",
    mmdb: "https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/country-lite.mmdb",
    asn: "https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/GeoLite2-ASN.mmdb",
  }

  // ===== 策略组 =====
  const proxyGroups = []

  // 节点选择 — 不按协议区分，直接列出全部节点
  proxyGroups.push({
    name: "节点选择",
    icon: `${CDN_QURE}Proxy.png`,
    type: "select",
    proxies: [...matchedProxies.map(p => p.name), "DIRECT"],
  })

  // 漏网之鱼
  proxyGroups.push({
    name: "漏网之鱼",
    icon: `${CDN_QURE}Final.png`,
    type: "select",
    proxies: ["节点选择", "DIRECT"],
  })
  // GLOBAL — 按文档建议书写完整：包含所有非 GLOBAL 分组
  proxyGroups.push({
    name: "GLOBAL",
    icon: `${CDN_QURE}Global.png`,
    type: "select",
    proxies: proxyGroups.map(g => g.name),
  })

  config["proxy-groups"] = proxyGroups

  // ===== DNS 配置 =====
  config.dns = {
    enable: true,
    ipv6: true,
    listen: "0.0.0.0:1053",
    "cache-algorithm": "arc",
    "use-hosts": true,
    "use-system-hosts": true,
    "enhanced-mode": "fake-ip",
    "fake-ip-range": "198.18.0.1/16",
    "fake-ip-range6": "fdfe:dcba:9876::1/64",
    "fake-ip-filter": [
      "geosite:connectivity-check",
      "geosite:private",
    ],
    "proxy-server-nameserver": ["https://dns.alidns.com/dns-query#DIRECT", "https://dns.doh.pub/dns-query#DIRECT"],
    "default-nameserver": ["223.5.5.5", "119.29.29.29"],
    "nameserver-policy": {
      "geosite:gfw": [
        "https://dns.cloudflare.com/dns-query#节点选择",
        "https://dns.google/dns-query#节点选择",
      ],
    },
    nameserver: [
      "https://dns.alidns.com/dns-query",
      "https://dns.doh.pub/dns-query",
    ],
    fallback: [
      "https://dns.cloudflare.com/dns-query#节点选择",
      "https://dns.google/dns-query#节点选择",
    ],
    "fallback-filter": {
      geoip: true,
      "geoip-code": "CN",
      ipcidr: [
        "240.0.0.0/4",
        "0.0.0.0/32",
        "127.0.0.0/8",
        "100.64.0.0/10",
      ],
    },
    "direct-nameserver": [
      "https://dns.alidns.com/dns-query#DIRECT",
      "https://dns.doh.pub/dns-query#DIRECT",
    ],
  }

  // ===== Hosts =====
  config.hosts = {
    "dns.alidns.com": ["223.5.5.5", "223.6.6.6"],
    "dns.doh.pub": ["1.12.12.12", "120.53.53.53"],
    "doh.pub": ["1.12.12.12", "120.53.53.53"],
    "dns.cloudflare.com": ["1.1.1.1", "1.0.0.1"],
    "dns.google": ["8.8.8.8", "8.8.4.4"],
    "services.googleapis.cn": "services.googleapis.com",
    "+.mcdn.bilivideo.com": ["0.0.0.0"],
    "+.mcdn.bilivideo.cn": ["0.0.0.0"],
  }

  // 数据源：https://github.com/MetaCubeX/meta-rules-dat

  // ===== Sniffer 配置 =====
  config.sniffer = {
    enable: true,
    "force-dns-mapping": true,
    "parse-pure-ip": true,
    "override-destination": true,
    sniff: {
      HTTP: {
        ports: [80, "8080-8880"],
        "override-destination": true,
      },
      TLS: {
        ports: [443, 8443],
      },
      QUIC: {
        ports: [443, 8443],
      },
    },
    "skip-domain": [
      "Mijia Cloud",
      "+.push.apple.com",
    ],
  }

  // ===== Rules =====
  // GEOIP 国家代码统一大写，对齐文档示例
  config["rules"] = [
    // 广告拦截（最优先）
    "GEOSITE,category-ads-all,REJECT",
    // 私有域名直连
    "GEOSITE,private,DIRECT",
    // 国内域名直连
    "GEOSITE,CN,DIRECT",
    // 国外域名走代理
    "GEOSITE,geolocation-!cn,节点选择",
    // IP 规则
    "GEOIP,private,DIRECT,no-resolve",
    "GEOIP,CN,DIRECT,no-resolve",
    "GEOIP,telegram,节点选择,no-resolve",
    // 兜底
    "MATCH,漏网之鱼",
  ]

  return config
}
