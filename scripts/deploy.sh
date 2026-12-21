#!/usr/bin/env bash
# novels-drama 部署：构建 → 上传前端 → 上传独立分析后端 → 安装 systemd → 配置 nginx → 冒烟
#
# 边界（重要）：
#   - 站点根 /home/ubuntu/novels-canvas 由多个页面共用（站点根 /=创作台，另挂 image / novelsim / studio）
#   - 静态根是 <站点根>/dist（nginx rewrite 到 server.py，server.py 再服务 dist/）
#   - 本脚本不覆盖 dist/index.html，也不上传、不重启共享的 server.py
#   - 只写 drama.html 与文件名以 drama- 开头的构建产物，避免影响其他页面
#   - 分析后端独立运行在 127.0.0.1:8770，systemd 单元 novels-drama-api.service；
#     nginx 只新增 /novels-drama-api/ 路由，不改动其他 location
#
# 凭据读仓库根 .env；SSH 优先本机 key 免密（BatchMode 试探），
# key 未配置的电脑回退 PuTTY plink/pscp + DEPLOY_PASS。
set -euo pipefail
cd "$(dirname "$0")/.."

[ -f .env ] || { echo "✗ 缺少 .env（参考 .env.example）"; exit 1; }
set -a; source .env; set +a
TARGET="${DEPLOY_USER}@${DEPLOY_HOST}"
REMOTE_DIR="${DEPLOY_REMOTE_DIR:?DEPLOY_REMOTE_DIR 未配置}"
BASE_PATH="${DEPLOY_BASE_PATH:-/novels-canvas}"
BASE_PATH="/${BASE_PATH#/}"; BASE_PATH="${BASE_PATH%/}"
BASE_URL="${DEPLOY_URL:-https://${DEPLOY_HOST}${BASE_PATH}}"
BASE_URL="${BASE_URL%/}"
ORIGIN="${BASE_URL%"$BASE_PATH"}"
ORIGIN="${ORIGIN%/}"
[ -n "$ORIGIN" ] || ORIGIN="https://${DEPLOY_HOST}"

API_APP_DIR="${DEPLOY_API_DIR:-/home/ubuntu/novels-drama-api}"
API_DATA_DIR="${DEPLOY_API_DATA_DIR:-/home/ubuntu/novels-drama-data}"
API_PORT="${DEPLOY_API_PORT:-8770}"
# 目标站点的 nginx 配置与 server_name（默认用 DEPLOY_HOST；可用环境变量覆盖）
NGINX_SITE="${DEPLOY_NGINX_SITE:-/etc/nginx/sites-enabled/stock-analysis}"
SERVER_NAME="${DEPLOY_SERVER_NAME:-$DEPLOY_HOST}"

if ssh -o BatchMode=yes -o ConnectTimeout=8 -o StrictHostKeyChecking=accept-new "$TARGET" true 2>/dev/null; then
  SSH=(ssh -o StrictHostKeyChecking=accept-new "$TARGET")
  SCP=(scp -o StrictHostKeyChecking=accept-new)
elif command -v plink >/dev/null 2>&1 && command -v pscp >/dev/null 2>&1 && [ -n "${DEPLOY_PASS:-}" ]; then
  SSH=(plink -batch -pw "$DEPLOY_PASS")
  SCP=(pscp -batch -pw "$DEPLOY_PASS")
  [ -n "${DEPLOY_HOSTKEY:-}" ] && SSH+=(-hostkey "$DEPLOY_HOSTKEY") && SCP+=(-hostkey "$DEPLOY_HOSTKEY")
  SSH+=("$TARGET")
else
  echo "✗ 本机 key 未装到服务器，且没有可用的 plink/pscp"; exit 1
fi

echo "==> 1/6 构建"
pnpm install --frozen-lockfile
# dist 是纯构建产物：尽量先用 shell 清空；清空失败（WorkBuddy 沙箱 safe-delete
# 按「本轮累计删除数」拦截）也不阻塞——vite 始终 emptyOutDir=false，不依赖清空，
# 旧哈希产物留在本地不影响部署（只上传 drama.html 引用的 drama-* 资产）。
rm -rf dist || true
pnpm exec tsc --noEmit
pnpm exec vite build --emptyOutDir false

echo "==> 2/6 产物校验"
test -f dist/drama.html
# 入口 bundle 必须从 drama.html 解析——不能 ls | head（会取到无关依赖块）
NEW_JS="$(grep -oE 'assets/drama-[^"]+\.js' dist/drama.html | head -1 | xargs basename)"
test -f "dist/assets/$NEW_JS" || { echo "✗ 入口 bundle $NEW_JS 不存在"; exit 1; }
LOCAL_DRAMA_ASSETS=$(ls dist/assets | grep -E '^drama-.*\.(js|css)$' | sort | tr '\n' '|')
[ -n "$LOCAL_DRAMA_ASSETS" ] || { echo "✗ 未取得本地 drama-* 产物清单"; exit 1; }
echo "    入口 bundle: $NEW_JS"

echo "==> 3/6 上传前端（只写 drama.html + assets）"
"${SCP[@]}" dist/drama.html "$TARGET:$REMOTE_DIR/dist/"
"${SCP[@]}" dist/assets/drama-* "$TARGET:$REMOTE_DIR/dist/assets/"

echo "==> 4/6 安装独立分析后端（$API_APP_DIR）"
REMOTE_USER="$("${SSH[@]}" 'id -un')"
REMOTE_GROUP="$("${SSH[@]}" 'id -gn')"
"${SSH[@]}" "sudo -n install -d -m 755 -o '$REMOTE_USER' -g '$REMOTE_GROUP' '$API_APP_DIR' && \
  sudo -n install -d -m 700 -o '$REMOTE_USER' -g '$REMOTE_GROUP' '$API_DATA_DIR'"
# 项目数据只保存在浏览器本地：清空旧服务器项目/任务目录，只保留配置与运行期临时目录。
"${SSH[@]}" "rm -rf '$API_DATA_DIR/projects' '$API_DATA_DIR/jobs' '$API_DATA_DIR/tmp' && \
  install -d -m 700 '$API_DATA_DIR/tmp'"
"${SCP[@]}" drama_api.py "$TARGET:$API_APP_DIR/drama_api.py"
# 技能正文就是分镜/生图的系统提示词，属于后端的一部分：整目录替换，避免陈旧技能残留。
"${SSH[@]}" "rm -rf '$API_APP_DIR/skills'"
"${SCP[@]}" -r skills "$TARGET:$API_APP_DIR/"
# 已移除访问口令；清理旧版本留下的 api.env（其中曾保存口令）
"${SSH[@]}" "rm -f '$API_APP_DIR/api.env'"

"${SSH[@]}" "sudo -n tee /etc/systemd/system/novels-drama-api.service >/dev/null" <<UNIT
[Unit]
Description=novels-drama casting analysis API
After=network.target

[Service]
Type=simple
User=$REMOTE_USER
Group=$REMOTE_GROUP
WorkingDirectory=$API_APP_DIR
Environment=DRAMA_API_BIND=127.0.0.1
Environment=DRAMA_API_PORT=$API_PORT
Environment=DRAMA_DATA_DIR=$API_DATA_DIR
Environment=PYTHONUNBUFFERED=1
ExecStart=/usr/bin/python3 $API_APP_DIR/drama_api.py
Restart=always
RestartSec=3
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
UNIT

"${SSH[@]}" "sudo -n systemctl daemon-reload && \
  sudo -n systemctl enable novels-drama-api.service >/dev/null && \
  sudo -n systemctl restart novels-drama-api.service"
"${SSH[@]}" "for i in \$(seq 1 30); do \
    code=\$(curl -fsS -o /dev/null -w '%{http_code}' http://127.0.0.1:$API_PORT/api/drama/health 2>/dev/null || true); \
    [ \"\$code\" = 200 ] && exit 0; sleep 0.5; done; \
  sudo -n systemctl status novels-drama-api.service --no-pager -l || true; exit 1"

echo "==> 5/6 配置 nginx /novels-drama-api/ 路由"
"${SSH[@]}" "sudo -n install -d -m 755 /etc/nginx/snippets && \
  sudo -n tee /etc/nginx/snippets/novels-drama-api.conf >/dev/null" <<NGINX
# novels-drama 独立分析后端（由 scripts/deploy.sh 管理）
location /novels-drama-api/ {
    client_max_body_size 64m;
    proxy_pass http://127.0.0.1:$API_PORT/;
    proxy_http_version 1.1;
    proxy_set_header Host \$host;
    proxy_set_header X-Real-IP \$remote_addr;
    proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto \$scheme;
    proxy_connect_timeout 15s;
    proxy_read_timeout 900s;
    proxy_send_timeout 900s;
    proxy_buffering off;
}
NGINX

NGINX_RESULT="$("${SSH[@]}" "sudo -n python3 - '${NGINX_SITE}' '${SERVER_NAME}'" <<'PY'
import shutil
import subprocess
import sys
import time
from pathlib import Path

site = Path(sys.argv[1])
server_name = sys.argv[2]
marker = "include /etc/nginx/snippets/novels-drama-api.conf;"
text = site.read_text(encoding="utf-8")
if marker in text:
    print("nginx route unchanged")
    raise SystemExit(0)

lines = text.splitlines(keepends=True)
out = []
inserted = 0
for index, line in enumerate(lines):
    out.append(line)
    if line.strip() != "server {":
        continue
    end = index + 1
    while end < len(lines) and lines[end].strip() != "}":
        end += 1
    block = "".join(lines[index + 1 : end])
    if f"server_name {server_name};" in block and (
        "listen 80;" in block or "listen 443 ssl;" in block
    ):
        out.append("    # novels-drama API（自动添加，勿手改）\n")
        out.append(f"    {marker}\n")
        inserted += 1

if inserted != 2:
    print(f"nginx route: expected 2 target server blocks, inserted {inserted}", file=sys.stderr)
    raise SystemExit(1)

backup = site.with_name(site.name + ".bak." + time.strftime("%Y%m%d-%H%M%S"))
shutil.copy2(site, backup)
site.write_text("".join(out), encoding="utf-8")
check = subprocess.run(["nginx", "-t"], capture_output=True, text=True)
if check.returncode != 0:
    shutil.copy2(backup, site)
    print(check.stdout + check.stderr, file=sys.stderr)
    print(f"nginx -t failed; restored {site} from {backup}", file=sys.stderr)
    raise SystemExit(1)
print(f"nginx route installed (backup: {backup})")
PY
)"
echo "    $NGINX_RESULT"
# 无论路由是否首次插入，snippet 内容都可能已变化（例如请求体上限）：每次都校验并重载。
"${SSH[@]}" "sudo -n nginx -t && sudo -n systemctl reload nginx"

echo "==> 6/6 冒烟"
# 前端资产
REFS=$(curl -sk "$BASE_URL/drama.html" | grep -oE 'assets/drama-[^"]+\.(js|css)' | sort -u)
[ -n "$REFS" ] || { echo "✗ 线上 drama.html 未取到资产引用"; exit 1; }
for r in $REFS; do
  code=$(curl -sk -o /dev/null -w '%{http_code}' "$BASE_URL/$r")
  [ "$code" = "200" ] || { echo "✗ 资产缺失: $r (HTTP $code)"; exit 1; }
  echo "    $r → 200"
done

# 公网 API 健康检查 + 配置接口无需口令即可读取（密钥仍是打码值）
API_HEALTH="$ORIGIN/novels-drama-api/api/drama/health"
code=$(curl -sk -o /dev/null -w '%{http_code}' "$API_HEALTH")
[ "$code" = "200" ] || { echo "✗ API 健康检查失败: $API_HEALTH (HTTP $code)"; exit 1; }
CONFIG_CODE=$(curl -sk -o /dev/null -w '%{http_code}' "$ORIGIN/novels-drama-api/api/drama/model-config")
[ "$CONFIG_CODE" = "200" ] || { echo "✗ 配置接口应返回 200，实际 $CONFIG_CODE"; exit 1; }
OLD_PROJECTS_CODE=$(curl -sk -o /dev/null -w '%{http_code}' "$ORIGIN/novels-drama-api/api/drama/projects")
[ "$OLD_PROJECTS_CODE" = "404" ] || { echo "✗ 旧项目接口应已删除，实际 HTTP $OLD_PROJECTS_CODE"; exit 1; }
echo "    API health → 200 · 配置 → 200 · 旧 /projects → 404"

# 服务器只允许保留 config/ 与运行期 tmp/；健康检查必须是 stateless。
"${SSH[@]}" "python3 - '$API_PORT' '$API_DATA_DIR'" <<'PY'
import json
import sys
import urllib.request
from pathlib import Path

port, data_dir = sys.argv[1], Path(sys.argv[2])
with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/drama/health", timeout=10) as response:
    health = json.loads(response.read().decode("utf-8"))
assert health.get("mode") == "stateless", health
assert health.get("storage") == "local-folder", health
assert "projects" not in health, health
assert (data_dir / "config" / "model-config.json").exists(), "model config missing"
entries = sorted(item.name for item in data_dir.iterdir())
assert entries == ["config", "tmp"], f"unexpected server data: {entries}"
print("    server: stateless · 仅 config/ + tmp/")
PY

# 校验双 profile 结构与密钥打码
"${SSH[@]}" "python3 - '$API_PORT'" <<'PY'
import json
import sys
import urllib.request

port = sys.argv[1]
with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/drama/model-config", timeout=10) as response:
    body = json.loads(response.read().decode("utf-8"))
assert body["activeProfile"] in ("public", "private"), body.get("activeProfile")
assert set(body.get("profiles", {})) == {"public", "private"}, body.get("profiles")
for profile in body["profiles"].values():
    assert "apiKey" in profile and "keySet" in profile
    assert not profile["apiKey"] or "*" in profile["apiKey"], "plaintext key in config response"
print("    profiles: public/private · 密钥未回传")
PY

echo "✓ 部署完成：$BASE_URL/drama.html"
echo "  API：$ORIGIN/novels-drama-api/api/drama/health"
echo "  模型配置：公共大模型 / 私有模型两套配置，保存时切换分析路由"
echo "  共享 dist/index.html、server.py 未改动，其他页面未触碰"
