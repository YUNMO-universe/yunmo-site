<div align="center">

<img src="assets/img/mark.png" width="88" alt="云墨" />

# 云墨 · Personal Site

**在代码与夜色之间，留一方云墨。**

一个手写、零构建的个人网站：项目、手记、近况，以及一个试着接入酷狗音乐的声音界面。

[![Live](https://img.shields.io/badge/preview-yunmo--universe.github.io%2Fyunmo--site-1f7667?style=flat-square)](https://yunmo-universe.github.io/yunmo-site/)
[![HTML](https://img.shields.io/badge/HTML-CSS-JavaScript-f3eee3?style=flat-square)](#)

</div>

![云墨个人站首页](docs/preview-home.webp)

![酷狗音乐界面](docs/preview-music.webp)

## 这个站

- **首页**：夜色主视觉、项目、手记、音乐与近况。
- **作品**：云墨博客工作台、知栈 KnoStack、LearnHarness Mobile、酷狗音乐实验、Field Notes。
- **手记**：3 篇可读的文章，包括酷狗接入与工作台的设计记录。
- **音乐**：搜索酷狗音乐、选择版本、加入歌单、播放 / 暂停 / 切歌 / 进度 / 音量 / 播放模式；失败时给出原因和跳转。
- **关于**：云墨的介绍、近况、联系方式与本站说明。
- 明暗主题、响应式布局、滚动显现、星夜 Canvas、唱片与均衡器动效。
- 没有后端、没有数据库、没有追踪脚本，也**没有构建步骤**。

## 本地预览

```bash
git clone https://github.com/YUNMO-universe/yunmo-site.git
cd yunmo-site
python3 -m http.server 4173
```

打开 <http://127.0.0.1:4173/>。

也可以直接双击 `index.html`，但音乐部分的 JSONP 与音频行为用本地 HTTP 服务会更接近线上。

## 酷狗音乐接入

音乐页是一个面向静态站的独立尝试，不代表与酷狗官方合作。它只使用酷狗公开 Web 接口中匿名可访问的部分：

| 用途 | 接口 | 说明 |
| --- | --- | --- |
| 搜索歌曲 | `songsearch.kugou.com/song_search_v2` | JSONP 请求；返回歌曲名、歌手、专辑、封面、时长与各音质 hash |
| 解析播放地址 | `m.kugou.com/app/i/getSongInfo.php?cmd=playInfo` | JSONP 请求；读取 `url` / `backup_url` |
| 播放 | HTML5 `<audio>` | 使用接口返回的音频直链，支持播放、暂停、进度与音量 |
| 跳转 | `kugou.com` 搜索页 | 播放失败或受限时，让用户去酷狗听原曲 |

实现要点：

- **不登录、不代理、不下载、不绕过限制**。需要会员或版权受限的曲目会解析失败，界面会显示原因，并提供去酷狗收听的链接。
- **地址有时效**。歌单只保存元数据，不保存播放直链；每次播放时重新解析。
- **失败是设计的一部分**。搜索失败、解析失败、自动播放被拦、音频链接过期，都有对应的提示。
- **初始歌单**收录了 4 首适合夜里的纯音乐；搜索到的新歌会加入队列并保存在浏览器本地。
- 非官方接口可能随时变化，功能只保证「尽力尝试」，不保证长期稳定。

更完整的技术记录见站点里的文章：[没有后端，也能试着接上酷狗音乐吗？](notes/music.html)。

> 页面里的搜索与歌曲信息来自酷狗音乐公开 Web 接口，版权归原权利人所有。请不要将本页用于商业分发、批量抓取，或绕过来自平台方的访问限制。

## 目录

```text
.
├── index.html              # 首页
├── works.html              # 作品
├── notes.html              # 手记列表
├── music.html              # 音乐（酷狗）
├── about.html              # 关于
├── 404.html                # 404
├── notes/
│   ├── hello-yunmo.html
│   ├── blog-studio.html
│   └── music.html
├── assets/
│   ├── css/style.css       # 唯一的设计系统样式表
│   ├── js/site.js          # 主题、导航、滚动显现、星夜 Canvas
│   ├── js/music.js         # 酷狗搜索、队列、播放器
│   ├── img/                # 品牌、封面、项目截图与 OG 图
│   └── fonts/              # 本地 Latin 可变字体与 OFL 许可证
├── docs/                   # README 预览图
├── site.webmanifest
├── robots.txt
└── .nojekyll
```

## 修改指南

- **改文案 / 页面**：直接编辑对应 `.html`。所有页面共用 `assets/css/style.css` 与 `assets/js/site.js`。
- **改手记**：新增一个 `notes/<slug>.html`，再在 `notes.html` 与首页的「手记」区域添加入口。
- **改初始歌单**：编辑 `assets/js/music.js` 顶部的 `initialTracks`。每首歌需要 `hash`、标题、歌手、专辑、封面与时长；播放地址会在点击时解析。
- **改主题色**：编辑 `assets/css/style.css` 顶部的 `:root` 与 `:root[data-theme="dark"]` 变量。
- **换站点图片**：替换 `assets/img/` 下的同名文件即可；`docs/` 里的图片仅用于 README。

## 部署

这个仓库可以直接作为静态站点根目录发布。

- **GitHub Pages（当前在线预览）**：仓库 `master` 分支根目录已启用 Pages，地址为 <https://yunmo-universe.github.io/yunmo-site/>。
- **Gitee**：源码同步到 [YUNMO-universe/yunmo-site](https://gitee.com/YUNMO-universe/yunmo-site)。如果该链接暂时不可访问，是因为仓库尚未设为公开；站点展示不依赖 Gitee Pages。Gitee Pages 对个人用户的服务当前处于暂停状态；如果后续恢复，可在仓库设置中把 Pages 源设为 `master` 根目录，无需改动任何文件。
- **其他静态托管**：Cloudflare Pages、Netlify、对象存储静态网站等都可以直接使用本仓库，构建命令留空，输出目录为仓库根目录。

因为所有路径都是相对路径，站点放置在主域名的子路径下也能正常工作。

## 设计与素材

- 视觉方向参考了 [Kirameku](https://github.com/Xinghongia/Kirameku) 的夜色、玻璃质感与星点，以及 [spring_blogs](https://github.com/RRTiamo/spring_blogs) 的生活档案馆气质；代码、排版和文字是重新写的，没有复制这两个仓库的实现。
- 站点使用 `Space Grotesk`、`Instrument Sans`、`JetBrains Mono`（均为 SIL Open Font License 1.1），来自云墨原有 Field Notes 站点的本地字体包。
- 品牌图形、头像与项目截图来自云墨自己的 GitHub 仓库：
  - [yunmo-blog-studio](https://github.com/YUNMO-universe/yunmo-blog-studio)
  - [learnharness-mobile](https://github.com/YUNMO-universe/learnharness-mobile)
  - [yunmo-universe.github.io](https://github.com/YUNMO-universe/yunmo-universe.github.io)
- 背景星夜、山形、轨道、唱片与知识图谱示意均由 HTML / CSS / SVG / Canvas 现场生成。

详细第三方说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 许可与声明

- 站点代码与设计：© 2025—2026 云墨，供个人学习与参考；转载或复用请保留来源与声明。
- 本站文章与图片：除另有说明外，版权归云墨所有。
- 酷狗音乐接入为非官方实验，不隶属、不代表酷狗音乐。音乐内容与相关商标归其权利人所有。
- 如果你在公开网络使用本站，请自行确认所用图片、字体、音乐接口与内容的授权范围。

---

如果也在做类似的事，欢迎在 [GitHub](https://github.com/YUNMO-universe) 或 [Gitee](https://gitee.com/YUNMO-universe) 找到我。
