#!/usr/bin/env bash
# novels-drama 部署：构建 → 只上传 drama.html + drama-* assets → 远端精确清理旧产物 → 冒烟
#
# 边界（重要）：
#   - 站点根 /home/ubuntu/novels-canvas 由多个页面共用（站点根 /=创作台，另挂 image / novelsim / studio）
#   - 静态根是 <站点根>/dist（nginx rewrite 到 server.py，server.py 再服务 dist/）
#   - 本脚本不覆盖 dist/index.html，也不上传、不重启 server.py
#   - 只写 drama.html 与文件名以 drama- 开头的构建产物，避免影响其他页面
#
# 凭据读仓库根 .env；SSH 优先本机 key 免密（BatchMode 试探），
# key 未配置的电脑回退 PuTTY plink/pscp + DEPLOY_PASS。
set -euo pipefail
cd "$(dirname "$0")/.."

[ -f .env ] || { echo "✗ 缺少 .env（参考 .env.example）"; exit 1; }
set -a; source .env; set +a
TARGET="${DEPLOY_USER}@${DEPLOY_HOST}"
REMOTE_DIR="${DEPLOY_REMOTE_DIR:?DEPLOY_REMOTE_DIR 未配置}"
BASE_URL="${DEPLOY_URL:-https://${DEPLOY_HOST}/novels-canvas}"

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

echo "==> 1/4 构建"
pnpm install --frozen-lockfile
pnpm build

echo "==> 2/4 产物校验"
test -f dist/drama.html
# 入口 bundle 必须从 drama.html 解析——不能 ls | head（会取到无关依赖块）
NEW_JS="$(grep -oE 'assets/drama-[^"]+\.js' dist/drama.html | head -1 | xargs basename)"
test -f "dist/assets/$NEW_JS" || { echo "✗ 入口 bundle $NEW_JS 不存在"; exit 1; }
LOCAL_DRAMA_ASSETS=$(ls dist/assets | grep -E '^drama-.*\.(js|css)$' | sort | tr '\n' '|')
[ -n "$LOCAL_DRAMA_ASSETS" ] || { echo "✗ 未取得本地 drama-* 产物清单"; exit 1; }
echo "    入口 bundle: $NEW_JS"

echo "==> 3/4 上传（只写 drama.html + assets）"
"${SCP[@]}" dist/drama.html "$TARGET:$REMOTE_DIR/dist/"
"${SCP[@]}" dist/assets/drama-* "$TARGET:$REMOTE_DIR/dist/assets/"

echo "==> 4/4 远端校验 + 精确清理旧 drama 产物"
"${SSH[@]}" bash -s <<REMOTE
set -e
cd $REMOTE_DIR/dist/assets
test -f ../drama.html
test -f $NEW_JS
# 精确清理：远端 drama-*.js/css 中不在本次构建白名单的一律删除（旧入口 bundle 等）。
# 其他页面产物文件名不带 drama 前缀，天然不受影响。
KEEP="|$LOCAL_DRAMA_ASSETS"
for f in drama-*.js drama-*.css; do
  [ -e "\$f" ] || continue
  case "\$KEEP" in
    *"|\$f|"*) ;;
    *) rm -f "\$f"; echo "已清理旧产物: \$f" ;;
  esac
done
echo "远端 drama-* 产物:"; ls -la drama-*.js drama-*.css
REMOTE

echo "==> 冒烟：$BASE_URL/drama.html"
REFS=$(curl -sk "$BASE_URL/drama.html" | grep -oE 'assets/drama-[^"]+\.(js|css)' | sort -u)
[ -n "$REFS" ] || { echo "✗ 线上 drama.html 未取到资产引用"; exit 1; }
for r in $REFS; do
  code=$(curl -sk -o /dev/null -w '%{http_code}' "$BASE_URL/$r")
  [ "$code" = "200" ] || { echo "✗ 资产缺失: $r (HTTP $code)"; exit 1; }
  echo "    $r → 200"
done
echo "✓ 部署完成：$BASE_URL/drama.html"
echo "  共享 dist/index.html、server.py 未改动，其他页面未触碰"
