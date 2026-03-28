#!/bin/bash
# ═══════════════════════════════════════════════
# 雨中墓城 — 部署脚本
# 在服务器上运行此脚本完成部署
# ═══════════════════════════════════════════════

set -e

echo "═══ 雨中墓城 部署开始 ═══"

# 1. 进入项目目录
cd "$(dirname "$0")/.."
PROJECT_DIR=$(pwd)
echo "项目目录: $PROJECT_DIR"

# 2. 安装依赖
echo "→ 安装 shared 依赖并构建..."
cd "$PROJECT_DIR/shared"
npm install --production=false
npm run build

echo "→ 安装 server 依赖..."
cd "$PROJECT_DIR/server"
npm install

echo "→ 安装 client 依赖并构建..."
cd "$PROJECT_DIR/client"
npm install
npm run build
echo "  前端构建完成: $PROJECT_DIR/client/dist/"

# 3. 创建 .env（如果不存在）
cd "$PROJECT_DIR/server"
if [ ! -f .env ]; then
  cp .env.example .env
  # 生成随机 JWT_SECRET
  JWT_SECRET=$(openssl rand -hex 32)
  sed -i "s/change-me-to-a-random-secret-in-production/$JWT_SECRET/" .env
  sed -i "s|CORS_ORIGIN=http://localhost:5173|CORS_ORIGIN=http://$(hostname -I | awk '{print $1}')|" .env
  echo "  已创建 .env 并生成随机 JWT_SECRET"
else
  echo "  .env 已存在，跳过"
fi

# 4. 创建数据目录和日志目录
mkdir -p "$PROJECT_DIR/server/data"
mkdir -p "$PROJECT_DIR/logs"

# 5. 启动/重启 pm2
cd "$PROJECT_DIR"
if command -v pm2 &> /dev/null; then
  pm2 delete rain-city-necropolis 2>/dev/null || true
  pm2 start ecosystem.config.cjs
  pm2 save
  echo "  pm2 已启动"
else
  echo "  ⚠️ pm2 未安装，请运行: npm install -g pm2"
  echo "  然后手动启动: pm2 start ecosystem.config.cjs"
fi

echo ""
echo "═══ 部署完成 ═══"
echo "  访问: http://$(hostname -I | awk '{print $1}'):3000"
echo ""
echo "后续步骤:"
echo "  1. 配置 nginx 反向代理: cp deploy/nginx.conf /etc/nginx/sites-available/rain-city"
echo "  2. 启用站点: ln -s /etc/nginx/sites-available/rain-city /etc/nginx/sites-enabled/"
echo "  3. 修改 server_name 为你的域名"
echo "  4. 重载 nginx: nginx -t && systemctl reload nginx"
echo "  5. 配置 HTTPS: certbot --nginx -d your-domain.com"
echo "  6. 设置 pm2 开机自启: pm2 startup && pm2 save"
