# 部署到云服务器 `money.gtworkout.top`（与健身 App 完全隔离）

> 全程**零 npm 依赖**，只需要服务器安装 Node.js 18+（建议 20/22），内存占用约 20～40 MB，**不会改动你现有健身 App 的任何配置或数据库**。

## 第一步：在智谱 BigModel 获取 API Key
1. 打开 https://open.bigmodel.cn/（你已登录）
2. 左侧进入 **「API Keys」**（或右上角头像 → API Keys）
3. 点击 **「添加新的 API Key」**，起个名字（例如 `suishouji`），复制生成的 Key 保存备用。
4. 默认使用免费额度友好的 `glm-4v-flash` 模型。

## 第二步：给 `gtworkout.top` 添加子域名（无需重买/重备案）
打开你域名 `gtworkout.top` 的 DNS 解析控制台，添加一条记录：
- 记录类型：`A`
- 主机记录：`money`
- 记录值：`你的云服务器公网 IP`

保存后几分钟即可通过 `money.gtworkout.top` 解析到同一台服务器。

## 第三步：在服务器上拉取代码并配置 `.env`
SSH 登录云服务器后执行：

```bash
mkdir -p /var/www
cd /var/www
git clone https://github.com/CGz4526/suishouji.git
cd suishouji
cp .env.example .env
nano .env
```

在 `.env` 里填好这两项即可（其他保持默认）：
```env
APP_PASSWORD=你自定义的访问密码
ZHIPU_API_KEY=你的智谱APIKey
ZHIPU_MODEL=glm-4v-flash
```

## 第四步：启动后台服务（systemd）
```bash
# 若你的 node 路径不是 /usr/bin/node，先用 which node 看一下并改 suishouji.service
cp deploy/suishouji.service /etc/systemd/system/suishouji.service
systemctl daemon-reload
systemctl enable --now suishouji
systemctl status suishouji
```

## 第五步：配置独立 Nginx 并申请免费 HTTPS 证书
```bash
cp deploy/nginx-money.gtworkout.top.conf /etc/nginx/sites-available/money.gtworkout.top
ln -s /etc/nginx/sites-available/money.gtworkout.top /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx

# 自动申请并配置 HTTPS（Let's Encrypt）
certbot --nginx -d money.gtworkout.top
```

完成后，用 iPhone **Safari** 打开：
**`https://money.gtworkout.top`**
输入 `APP_PASSWORD` 解锁 → 分享 → **添加到主屏幕**！

## 日常更新代码
```bash
cd /var/www/suishouji
git pull
systemctl restart suishouji
```
数据保存在 `data/store.json`（每天会自动备份一份到 `backups/`，保留最近 30 天），更新代码不会覆盖你的账本数据。
