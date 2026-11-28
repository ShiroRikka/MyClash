// 回归测试：读取 ShiroRikka.js，在内存中补充 module.exports 后执行
"use strict"

const fs = require("fs")
const path = require("path")

const src = fs.readFileSync(path.join(__dirname, "..", "ShiroRikka.js"), "utf8")
const { main } = eval(src + '\nmodule.exports = { main }')

// ===== 测试用例 =====
// 应保留的节点（覆盖内核白名单内的全部协议 + 别名）
const keepNodes = [
  { type: "vless", name: "Vless1", server: "a.com", port: 443, uuid: "x", encryption: "none" },
  { type: "vless", name: "Vless2", server: "b.com", port: 443, uuid: "x", encryption: "none" },
  { type: "vmess", name: "Vmess1", server: "c.com", port: 443, uuid: "x", method: "auto", security: "auto" },
  { type: "ss", name: "Ss1", server: "d.com", port: 443, password: "p", cipher: "aes-256-gcm" },
  { type: "ssr", name: "Ssr1", server: "f.com", port: 443, password: "p", method: "chacha20-ietf", obfs: "plain" },
  { type: "hysteria2", name: "Hy2", server: "g.com", port: 443, password: "p", sni: "g.com", up: 50, down: 50 },
  { type: "hysteria", name: "Hy1", server: "h.com", port: 443, password: "p", sni: "h.com", obfs: "none", up: 50, down: 50 },
  { type: "tuic", name: "Tuic1", server: "j.com", port: 443, uuid: "x", password: "p", sni: "j.com", concurrency: 1 },
  { type: "masque", name: "Masque1", server: "k.com", port: 443, "public-key": "pk", "private-key": "sk", sni: "k.com" },
  { type: "anytls", name: "AnyTls1", server: "l.com", port: 443, password: "p", sni: "l.com" },
  { type: "wireguard", name: "WG1", server: "m.com", port: 51820, "private-key": "sk", "public-key": "pk", ip: "10.0.0.2", mtu: 1420 },
  { type: "mieru", name: "Mieru1", server: "n.com", port: 443, username: "u", password: "p", sni: "n.com" },
  { type: "trojan", name: "Trojan1", server: "r.com", port: 443, password: "p", sni: "r.com" },
  { type: "snell", name: "Snell1", server: "s.com", port: 443, password: "p", psk: "x" },
  { type: "socks", name: "Socks1", server: "t.com", port: 1080 },
  { type: "socks5", name: "Socks5Alias", server: "u.com", port: 1080 },
  { type: "http", name: "Http1", server: "w.com", port: 8080 },
  { type: "shadowquic", name: "SQ1", server: "x.com", port: 443, password: "p", sni: "x.com" },
  { type: "ssh", name: "Ssh1", server: "z.com", port: 22, username: "u", password: "p" },
]

// 不应保留的节点（内核不支持的 NaïveProxy + 内核不识别的别名 + 文档收录但白名单外的类型）
const dropNodes = [
  // Mihomo 内核不支持的协议
  { type: "naive", name: "NaiveAlias1", server: "o.com", port: 443, password: "p", sni: "o.com" },
  { type: "naiveproxy", name: "NaiveAlias2", server: "p.com", port: 443, password: "p", sni: "p.com" },
  { type: "naïveproxy", name: "NaiveAlias3", server: "q.com", port: 443, password: "p", sni: "q.com" },
  // 内核不识别的别名
  { type: "hy2", name: "Hy2Alias", server: "i.com", port: 443, password: "p", sni: "i.com", up: 50, down: 50 },
  { type: "shadowsocks", name: "Ss2Alias", server: "e.com", port: 443, password: "p", method: "aes-256-gcm" },
  { type: "sockss", name: "SockssAlias", server: "v.com", port: 1080 },
  // 内核不识别的 type（v1.19.33 实测 unsupport proxy type: tls），v4.43 起整类丢弃
  { type: "tls", name: "Tls1", server: "y.com", port: 443, sni: "y.com" },
  // 文档收录但白名单外的类型
  { type: "easytier", name: "EasyTier1", server: "et.com", port: 2443, "peer-id": "x" },
  { type: "tailscale", name: "Tailscale1", server: "ts.com", port: 41641, key: "x" },
  { type: "openvpn", name: "OpenVpn1", server: "ovp.com", port: 1194, config: "xxx" },
  { type: "sudoku", name: "Sudoku1", server: "sk.com", port: 443, password: "p" },
  { type: "trusttunnel", name: "TrustTunnel1", server: "tt.com", port: 443, "public-key": "pk", sni: "tt.com" },
  { type: "zerotier", name: "ZeroTier1", server: "zt.com", port: 9993, controller: "0.0.0.0:9993", token: "x", network: "x" },
  { type: "direct", name: "Direct1" },
  { type: "dns", name: "Dns1", server: "8.8.8.8" },
]

const allProxies = [...keepNodes, ...dropNodes]
const result = main({ proxies: allProxies })

let failures = 0
function check(cond, msg) {
  if (!cond) {
    console.error(`❌ ${msg}`)
    failures++
  }
}

// 1. 节点数
const actualCount = result.proxies.length
check(actualCount === keepNodes.length, `节点数：预期 ${keepNodes.length}，实际 ${actualCount}`)

const outputNames = new Set(result.proxies.map(p => p.name))

// 2. 应保留的节点全在
for (const n of keepNodes) {
  check(outputNames.has(n.name), `预期节点缺失：${n.name}`)
}

// 3. 应丢弃的节点都不在
for (const n of dropNodes) {
  check(!outputNames.has(n.name), `不应保留的节点出现：${n.name}`)
}

// 3.5 socks 改写：type: socks 应输出为 socks5（内核只认 socks5）
const socksOut = result.proxies.find(p => p.name === "Socks1")
check(!!socksOut && socksOut.type === "socks5", `Socks1 的 type 应改写为 socks5，实际 ${socksOut && socksOut.type}`)

// 4. proxy-groups：官方策略组全家桶 + 顶层节点选择
const STRATEGY = ["手动选择", "自动选择", "自动回退", "负载均衡"]
const STRATEGY_TYPE = { 手动选择: "select", 自动选择: "url-test", 自动回退: "fallback", 负载均衡: "load-balance" }
check(result["proxy-groups"].length === STRATEGY.length + 1, `策略组数：预期 ${STRATEGY.length + 1}，实际 ${result["proxy-groups"].length}`)
for (const name of STRATEGY) {
  const g = result["proxy-groups"].find(x => x.name === name)
  check(!!g, `缺少策略组：${name}`)
  check(!!g && g.type === STRATEGY_TYPE[name], `${name} 类型应为 ${STRATEGY_TYPE[name]}，实际 ${g && g.type}`)
  check(!!g && g["include-all-proxies"] === true, `${name} 应含 include-all-proxies: true`)
  check(!!g && (g.type === "select" || g.url === "https://www.gstatic.com/generate_204"), `${name} 健康检查地址缺失`)
}
const nodeSelect = result["proxy-groups"].find(g => g.name === "节点选择")
check(!!nodeSelect && nodeSelect.type === "select", "缺少顶层节点选择（select）")
check(!!nodeSelect && JSON.stringify(nodeSelect.proxies) === JSON.stringify([...STRATEGY, "DIRECT"]), `节点选择成员应为 ${STRATEGY.join("/")} + DIRECT，实际 ${nodeSelect && JSON.stringify(nodeSelect.proxies)}`)
// 协议时代的分组应彻底消失
for (const stale of ["VLESS", "VMess", "Hysteria2", "自动回退-负载均衡", "VLESS-自动回退"]) {
  check(!result["proxy-groups"].some(g => g.name === stale), `协议分组残留：${stale}`)
}

// 5. 规则与 DNS 全部引用 节点选择，不允许再直接引用 GLOBAL
for (const stale of ["漏网之鱼", "VLESS"]) {
  check(!JSON.stringify(result).includes(stale), `已删除分组残留引用：${stale}`)
}
check(result["rules"].includes("GEOSITE,geolocation-!cn,节点选择"), "GEOSITE,geolocation-!cn 应指向 节点选择")
check(result["rules"].includes("GEOIP,telegram,节点选择,no-resolve"), "GEOIP,telegram 应指向 节点选择")
check(result["rules"].includes("MATCH,节点选择"), "兜底规则应为 MATCH,节点选择")
check(!JSON.stringify(result["rules"]).includes("GLOBAL"), "规则不应直接引用 GLOBAL")
check(result.dns["nameserver-policy"]["geosite:gfw"].every(u => u.endsWith("#节点选择")), "nameserver-policy 应回源 #节点选择")
check(result.dns.fallback.every(u => u.endsWith("#节点选择")), "fallback 应回源 #节点选择")
for (const rule of result["rules"]) {
  const parts = rule.split(",")
  const target = parts[parts.length - 1] === "no-resolve" ? parts[parts.length - 2] : parts[parts.length - 1]
  check(["节点选择", "DIRECT", "REJECT"].includes(target), `规则引用了未知策略：${rule}`)
}

// 9. GEOIP 大写统一
check(result["rules"].includes("GEOSITE,CN,DIRECT"), "应有 GEOSITE,CN,DIRECT（大写 CN）")
check(result["rules"].includes("GEOIP,CN,DIRECT,no-resolve"), "应有 GEOIP,CN,DIRECT,no-resolve（大写 CN）")
check(!result["rules"].includes("GEOSITE,cn,DIRECT"), "不应有小写 cn 的 GEOSITE 规则")
check(!result["rules"].includes("GEOIP,cn,DIRECT,no-resolve"), "不应有小写 cn 的 GEOIP 规则")

// 10. geox-url 官方源
check(result["geox-url"].geoip.includes("github.com/MetaCubeX/meta-rules-dat"), `geoip 应用官方源，实际 ${result["geox-url"].geoip}`)
check(result["geox-url"].asn.includes("github.com/MetaCubeX/meta-rules-dat"), `asn 应用官方源，实际 ${result["geox-url"].asn}`)
check(!result["geox-url"].geoip.includes("testingcf"), "不应再用 testingcf.jsdelivr.net")
check(!result["geox-url"].asn.includes("xishang0128"), "不应再用个人 fork xishang0128")

// 11. dns.doh.pub
check(result.dns.nameserver.includes("https://dns.doh.pub/dns-query"), "nameserver 应包含 dns.doh.pub")
check(result.dns["proxy-server-nameserver"].includes("https://dns.doh.pub/dns-query#DIRECT"), "proxy-server-nameserver 应包含 dns.doh.pub")
check(result.dns["direct-nameserver"].includes("https://dns.doh.pub/dns-query#DIRECT"), "direct-nameserver 应包含 dns.doh.pub")

// 12. hosts 含 dns.doh.pub
check("dns.doh.pub" in result.hosts, "hosts 应含 dns.doh.pub")

// 输出摘要
console.log(`✅ 节点数：${actualCount}（${keepNodes.length} 保留 + ${dropNodes.length} 丢弃）`)
console.log(`✅ 策略组：${STRATEGY.join(" / ")} + 节点选择（顶层手动切换）`)
console.log(`✅ 规则/DNS：全部引用 节点选择`)

if (failures === 0) {
  console.log(`\n🎉 全部通过`)
  process.exit(0)
} else {
  console.error(`\n💥 ${failures} 项失败`)
  process.exit(1)
}
