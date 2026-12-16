<div align="center">

<img src="assets/img/mark.png" width="88" alt="云墨" />

# 云墨 · Personal Site

**在代码与夜色之间，留一方云墨。**

一个个人网站：项目、手记、生活片段、近况，以及一颗由 **MoeKoe Music 同款核心**驱动的音乐界面。

[![Live](https://img.shields.io/badge/preview-yunmo--universe.github.io%2Fyunmo--site-1f7667?style=flat-square)](https://yunmo-universe.github.io/yunmo-site/)
[![MoeKoe core](https://img.shields.io/badge/music-core%20%C2%B7%20KuGouMusicApi%20MIT-c25738?style=flat-square)](https://github.com/MakcRe/KuGouMusicApi)
[![Gitee](https://img.shields.io/badge/source-gitee.com%2FYUNMO--universe%2Fyunmo--site-c25738?style=flat-square)](https://gitee.com/YUNMO-universe/yunmo-site)
[![HTML](https://img.shields.io/badge/frontend-HTML%20%C2%B7%20CSS%20%C2%B7%20JS-f3eee3?style=flat-square)](#)

</div>

![云墨个人站首页](docs/preview-home.webp)

![生活页：说说、影像与时光](docs/preview-life.webp)

![酷狗音乐界面](docs/preview-music.webp)

<sub>本地全栈运行时的音乐页；当前 GitHub Pages 线上预览使用静态托管，会显示「兼容模式」。</sub>

## 这个站

- **首页**：夜色主视觉、项目、手记、生活、音乐与近况。
- **作品**：云墨博客工作台、知栈 KnoStack、LearnHarness Mobile、MoeKoe 核心音乐界面、Field Notes。
- **手记**：3 篇可读的文章；自动生成目录、移动端目录与阅读进度条。
- **生活**：说说（便利贴、弹簧悬停、图片灯箱）、影像墙（四组相册扇面展开、分类筛选、灯箱）与时光河流（SVG 路径动画、横向拖拽）。
- **音乐**：搜索酷狗音乐、选择版本、加入歌单、播放 / 暂停 / 切歌 / 进度 / 音量 / 播放模式。
- **关于**：云墨的介绍、近况、联系方式与本站说明。
- 明暗主题、响应式布局、暖纸 / 墨绿玻璃质感、滚动显现、星夜 Canvas、唱片与均衡器动效。
- 前端没有构建步骤；后端只有一个 Node 服务，专门服务音乐页。
- 后端不可用时，音乐页自动回退到酷狗公开 Web 接口，网站其余部分保持纯静态。

## 音乐后端：MoeKoe Music 的同款核心

[MoeKoe Music](https://github.com/MoeKoeMusic/MoeKoeMusic) 是一款开源的酷狗第三方客户端。它的签名、设备注册与播放地址解析来自它依赖的 Node.js 库 [MakcRe/KuGouMusicApi](https://github.com/MakcRe/KuGouMusicApi)。本项目的音乐后端复用了**同一条核心链路**，并且固定到 MoeKoe Music 当前使用的提交 `43136d7efbdecf46db9f15669237f082a70e2e6d`。

```text
浏览器音乐页
  │
  ├── /api/music/*  ──►  Node 后端  ──►  kugoumusicapi  ──►  酷狗
  │                          │
  │                          ├─ 设备身份 / 注册 / 签名
  │                          ├─ 搜索结果整理
  │                          ├─ 播放地址解析
  │                          └─ HTTPS Range 音频流
  │
  └─ 后端未连接  ──►  浏览器 JSONP 公开接口（兼容模式）
```

后端能力：

| 端点 | 作用 |
| --- | --- |
| `GET /api/music/health` | 检查核心与设备注册状态，前端据此显示「MoeKoe 核心」或「兼容模式」 |
| `GET /api/music/search?q=...` | 通过核心 `/search` 搜索歌曲，并整理成前端使用的结构 |
| `GET /api/music/resolve?hash=...` | 通过核心 `/song/url` 解析标准音质播放地址，标记试听片段 |
| `GET /api/music/stream?hash=...` | 由后端以 HTTPS 流式转发音频，保留 Range，不向浏览器暴露真实 CDN 地址 |

实现细节：

- **设备注册**：启动时注册设备，把 `KUGOU_API_*` 与可用的 `dfid` 注入后续核心请求；设备标识保存在 `.data/kugou-device.json`，可在多次启动间复用。
- **平台模式**：默认 `platform=lite`（酷狗概念版），与 MoeKoe 的匿名 `free_part` 行为保持一致。
- **白名单**：只暴露 health、search、resolve、stream 四个读取接口，不开放登录、歌单写入、下载或任意上游路径。
- **流代理**：音频 CDN 常是 HTTP，直接播放会触发 HTTPS 页面的混合内容限制，因此音频由后端转发。
- **失败回退**：核心要求交互式安全验证时，后端会尝试只读的公开接口；后端本身不可达时，前端继续走已有的 JSONP 路径。
- **版权边界**：不登录、不下载、不绕过会员或版权限制。受限曲目可能只返回试听片段；拿不到地址时会给出原因和酷狗链接。
- **稳定性不是承诺**：酷狗风控与非官方接口会变化。后端会在核心触发风控时冷却并切换到只读回退通道，标记试听片段，错误时说明原因；它不会假装永远不会失败。

> MoeKoe Music 项目本身以 GPL-2.0 发布；本项目使用的是它依赖的 MIT 许可库 `kugoumusicapi`，没有复制 MoeKoe 客户端代码。归属说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

更完整的工作记录见：[给音乐界面，换一颗 MoeKoe 的核心](notes/music.html)。

## 本地运行

```bash
npm install
npm start
```

需要 Node.js 20.19+。打开 <http://127.0.0.1:8787/>。页面与 API 同源，音乐页徽标会显示「MoeKoe 核心 · 已连接」。

- 端口默认 `8787`，可用环境变量 `PORT` 修改。很多云平台会自动注入 `PORT`。
- 只想预览静态页面（音乐走兼容模式）：

  ```bash
  python3 -m http.server 4173
  ```

- 本地前端与后端分开跑时，在 `assets/js/music-config.js` 写入后端地址，或运行时执行 `localStorage.setItem('yunmo-music-api', 'http://127.0.0.1:8787/api')` 后刷新。

可选环境变量见 [.env.example](.env.example)。  
Docker：`docker compose up -d`。  
设备信息保存在 `.data/`；在容器部署中建议把这个目录挂载为持久卷。

## 部署

页面与 API 都在这一个 Node 服务里，所以推荐直接部署整个仓库：

- **Node 服务**：构建/启动命令为 `npm install`、`npm start`；提供持久磁盘给 `.data/`。Render、Railway、Fly.io、VPS 或自己的服务器都可以。
- **Docker**：

  ```bash
  docker build -t yunmo-site .
  docker run -d --name yunmo-site -p 8787:8787 -v yunmo-data:/app/.data yunmo-site
  ```

- **只有静态托管（例如当前 GitHub Pages 预览）**：页面正常，音乐自动进入「兼容模式」。要切到核心模式，把本仓库部署成 Node 服务，再在 `assets/js/music-config.js` 里把 `window.YUNMO_MUSIC_API` 设为后端的 `https://.../api`（后端已支持跨域）。
- **Gitee**：公开源码镜像在 [YUNMO-universe/yunmo-site](https://gitee.com/YUNMO-universe/yunmo-site)。Gitee Pages 暂时无法开通；需要后端时请按上面的 Node / Docker 方式部署。

> 当前在线预览地址仍由 GitHub Pages 提供静态页面，因此除非把后端部署到公网，音乐页会显示「兼容模式」。

## 目录

```text
.
├── index.html              # 首页
├── works.html              # 作品
├── notes.html              # 手记列表
├── life.html               # 生活：说说 / 影像 / 时光
├── music.html              # 音乐界面
├── about.html              # 关于
├── 404.html
├── notes/
│   ├── hello-yunmo.html
│   ├── blog-studio.html
│   └── music.html
├── assets/
│   ├── css/style.css       # 唯一的设计系统样式表
│   ├── js/site.js          # 主题、导航、滚动显现、文章目录、阅读进度
│   ├── js/life.js          # 生活页 tabs、灯箱、筛选、时间河流
│   ├── js/music.js         # 音乐 UI、后端检测与兼容回退
│   ├── js/music-config.js  # 可选：指向独立部署的音乐后端
│   ├── img/
│   └── fonts/
├── server/
│   └── index.js            # Node 后端：健康检查、搜索、解析、流代理
├── LICENSES/
│   └── kugoumusicapi.txt   # MIT 许可证
├── package.json
├── package-lock.json
├── Dockerfile
├── docker-compose.yml
├── .env.example
├── docs/
├── site.webmanifest
├── robots.txt
└── .nojekyll
```

## 修改指南

- **改文案 / 页面**：直接编辑对应 `.html`。页面共用 `assets/css/style.css` 与 `assets/js/site.js`。
- **改手记**：新增一个 `notes/<slug>.html`，再在 `notes.html` 与首页的「手记」区域添加入口。文章里的 `h2[id]` 会自动进入目录。
- **改说说 / 影像 / 时光**：编辑 `life.html` 里的 `.moment-note`、`.gallery-item`、`.river-card` 区块；页内 tabs 用 `data-life-tab` 关联。
- **改初始歌单**：编辑 `assets/js/music.js` 顶部的 `initialTracks`。
- **改音乐后端端口 / 设备**：看 `.env.example`；或直接设置云平台的环境变量。
- **改 API 地址**：编辑 `assets/js/music-config.js`。
- **改主题色**：`assets/css/style.css` 顶部的 `:root` 与 `:root[data-theme="dark"]`。

## 设计与素材

- 视觉方向参考了 [Kirameku](https://github.com/Xinghongia/Kirameku) 的夜色、玻璃质感与星点，以及 [spring_blogs](https://github.com/RRTiamo/spring_blogs) 的生活档案馆气质；新增的「生活」页参考了 Kirameku 的说说、相册与时间归档思路。代码、排版和文字是重新写的。
- 这次沿用「静态前端 + Node 音乐后端」架构，没有迁移到 Next.js / FastAPI / PostgreSQL / Vue-Pure-Admin；评论与全内容管理后台也不在本次改造范围内。
- 字体：`Space Grotesk`、`Instrument Sans`、`JetBrains Mono`（SIL OFL 1.1）。
- 品牌图形、头像与项目截图来自云墨自己的 GitHub 仓库。
- 背景星夜、山形、轨道、唱片与知识图谱示意均由 HTML / CSS / SVG / Canvas 现场生成。

详细第三方说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 许可与声明

- 站点前端、文案与设计：© 2025—2026 云墨，供个人学习与参考；转载或复用请保留来源与声明。
- 音乐后端核心：`kugoumusicapi`，MIT License，版权归 MakcRe 及贡献者；许可证见 [LICENSES/kugoumusicapi.txt](LICENSES/kugoumusicapi.txt)。
- MoeKoe Music 是独立的 GPL-2.0 项目；本项目只使用其依赖的核心库，不代表 MoeKoe Music 官方，也不包含其客户端代码。
- 酷狗音乐接入为非官方实验，不隶属、不代表酷狗音乐。音乐内容与相关商标归其权利人所有。
- 如果你在公开网络使用本站，请自行确认所用图片、字体、音乐接口与内容的授权范围。

---

如果也在做类似的事，欢迎在 [GitHub](https://github.com/YUNMO-universe) 或 [Gitee](https://gitee.com/YUNMO-universe) 找到我。
