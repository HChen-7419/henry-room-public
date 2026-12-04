<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/readme-cover-dark.svg">
  <img src=".github/assets/readme-cover-light.svg" alt="Henry's Room · Public Source Edition" width="1280">
</picture>

<h1 align="center">Henry 的空间 · 公开源码版</h1>

<p align="center">
  技术实践 · 见闻随笔 · 进步笔记<br>
  <sub>一个围绕写作和阅读慢慢长成的空间，由 HenryChan 创建。</sub>
</p>

<p align="center">
  <a href="https://docs.098555.xyz/room/"><img src=".github/assets/readme-docs-button.svg" width="230" height="55" alt="查看项目文档"></a><br>
  <sub>安装、配置与部署教程统一在文档站维护。</sub>
</p>

<p align="center">
  <a href="#运行截图">运行截图</a> ·
  <a href="#功能概览">功能概览</a> ·
  <a href="#架构与数据">架构与数据</a> ·
  <a href="#项目结构">项目结构</a> ·
  <a href="#署名与授权">署名与授权</a>
</p>

---

## 写作留下来，界面安静一点

**内容优先，交互克制，数据有归属。** 这份公开源码保留了 Henry 的空间的居中首页、纸面与夜色、文章封面和细微的阅读动效。精选、近期写作和专题帮人找到文章；打开正文后，目录和阅读进度在需要时提供线索。

Henry 的空间从一个个人博客开始，慢慢长成了一套写作与阅读系统。公开版保留的是其中可以独立运行的前台：一篇文章可以出现在精选、专题或归档里，但打开正文之后，页面会把注意力交还给文字。

## 运行截图

截图来自公开版实际运行的页面。桌面展示浅色首页和深色正文，手机宽度下展示搜索结果与本机稍后阅读。

**桌面首页 · 浅色主题**

[![浅色桌面首页，展示居中标题和精选文章](.github/assets/screenshots/desktop-home.jpg)](.github/assets/screenshots/desktop-home.jpg)

**桌面文章 · 深色主题**

[![深色桌面文章页，展示文章封面、正文、代码块和目录](.github/assets/screenshots/desktop-dark-article.jpg)](.github/assets/screenshots/desktop-dark-article.jpg)

| 手机 · 站内搜索 | 手机 · 阅读空间 |
| :---: | :---: |
| [<img src=".github/assets/screenshots/mobile-search.jpg" width="280" alt="手机宽度下搜索写作，列表显示三篇样稿">](.github/assets/screenshots/mobile-search.jpg) | [<img src=".github/assets/screenshots/mobile-reading.jpg" width="280" alt="手机宽度下的阅读空间，稍后阅读清单显示两篇已收藏的文章">](.github/assets/screenshots/mobile-reading.jpg) |

## 功能概览

### 公开版保留什么

| 区域 | 公开版能力 |
| --- | --- |
| 首页 | 可指定的精选文章、精选之外最近十篇写作、专题与近况 |
| 文章发现 | 全量浏览、分类与静态分页、年月归档、标签、站内搜索和相关文章 |
| 阅读体验 | 自适应排版、浅深色主题、分级目录、阅读进度圆环、上下篇和图片灯箱 |
| 文章身份 | 封面编号来自独立登记表，同一篇文章及其译文共用编号，不因筛选、排序或分页而改变 |
| 阅读空间 | 稍后阅读和阅读历史保存在当前浏览器，不需要账号，也不跨设备同步 |
| 个人页面 | 中英文前台、关于、现在和静态友链 |
| 内容分发 | RSS、JSON Feed、站点地图、分享卡片和搜索引擎结构化数据 |

### 阅读样稿

公开版用三篇新写的样稿和对应译文展示阅读界面，不附带原站文章。

| 封面编号 | 中文 | English |
| --- | --- | --- |
| 01 | [留一点空白给阅读](src/content/posts/notes-on-quiet-pages.md) | [English edition](src/content/posts/en/notes-on-quiet-pages.md) |
| 02 | [把搜索索引做小一点](src/content/posts/a-small-static-index.md) | [English edition](src/content/posts/en/a-small-static-index.md) |
| 03 | [没有安排的一段散步](src/content/posts/walking-without-a-plan.md) | [English edition](src/content/posts/en/walking-without-a-plan.md) |

### 和私人版的区别

公开版不包含生产后台、评论、邮件订阅、访问统计、访客友链申请或私密内容，也不带原站业务数据、部署配置或历史。友链是随源码提供的静态目录；文章和站点内容由仓库中的文件维护。

## 架构与数据

**静态优先，阅读不依赖后台。** Astro 在构建时生成页面、搜索索引和订阅源。打开搜索时，浏览器才加载当前语言的索引；查找在浏览器中完成，不把关键词发送给搜索服务。稍后阅读与阅读历史也只写入当前浏览器。

```mermaid
flowchart LR
    Source["Markdown 文章 · 站点数据"] --> Build["Astro 静态构建"]
    Build --> Pages["页面 · 样式 · 分享图"]
    Build --> Index["中英文搜索索引"]
    Build --> Feeds["RSS · JSON Feed · 站点地图"]
    Pages --> Browser["读者的浏览器"]
    Index --> Browser
    Browser <--> Local["本机稍后阅读与历史"]
```

### 每类数据，各归其位

| 数据 | 位置 | 说明 |
| --- | --- | --- |
| 文章与译文 | [`src/content/posts/`](src/content/posts/) | Markdown 内容，草稿不进入公开列表、搜索索引或订阅源 |
| 封面编号 | [`src/data/article-issues.json`](src/data/article-issues.json) | 独立于文章顺序和发布时间 |
| 首页精选 | [`src/data/site-settings.json`](src/data/site-settings.json) | 记录当前精选文章 |
| 双语站点资料 | [`src/data/site.ts`](src/data/site.ts)、[`src/data/site-en.ts`](src/data/site-en.ts) | 首页、专题、关于、现在与站点信息 |
| 友链 | [`src/data/friend-links.json`](src/data/friend-links.json) | 随源码分发的静态示例目录 |
| 搜索与订阅源 | `dist/` 中的 `search.json`、`feed.xml`、`feed.json` | 中英文分别生成，不作为手工维护的数据源 |
| 稍后阅读与历史 | 浏览器本地存储 | 不上传；换浏览器或清除数据后不会同步或恢复 |

## 安全与维护

公开版没有密码解锁。Markdown 一旦进入公开仓库，`draft: true` 只影响构建输出，不能隐藏源码。类似地，`noindex` 只是收录提示，不是访问控制。

测试与构建检查覆盖文章导航、基础交互、静态资源引用、中英文搜索与订阅源、站点地图和前端体积预算。测试通过、生成产物和正式上线是不同的检查点。

## 项目结构

```text
.
├── src/
│   ├── content/posts/       # 中文文章与英文译文
│   ├── components/          # 导航、文章封面和共享阅读组件
│   ├── layouts/             # 全局布局与页面元信息
│   ├── pages/               # 中英文页面、搜索索引和订阅源
│   ├── data/                # 站点资料、精选、静态友链和封面编号
│   ├── i18n/                # 界面文案与语言路由
│   ├── lib/                 # 文章、专题和分页相关逻辑
│   ├── scripts/features/    # 搜索、目录、阅读记录等客户端交互
│   └── styles/              # 共享样式与页面专属样式
├── public/                  # 站点图标和公开版分享图
├── scripts/                 # 构建处理、产物检查与体积预算
├── tests/                   # JavaScript 回归测试
└── .github/assets/          # README 双主题封面与运行截图
```

### 代码索引

| 想了解 | 从这里读起 |
| --- | --- |
| Markdown 文章字段 | [内容集合定义](src/content.config.ts) |
| 首页精选与文章浏览结构 | [文章浏览模型](src/lib/article-browser.mjs)、[精选设置](src/data/site-settings.json) |
| 搜索与本机阅读空间 | [搜索模型](src/scripts/features/search-model.ts)、[阅读空间逻辑](src/scripts/features/reading.ts) |
| 页面布局与设计语言 | [全局布局](src/layouts/Base.astro)、[设计系统样式](src/styles/design-system.css) |
| 构建和发布边界 | [Astro 配置](astro.config.mjs)、[公开产物检查](scripts/check-public-release.mjs) |

## 第三方组件

感谢 Astro 及相关工具的维护者。Astro 及其 RSS、Sitemap 和 Markdown 集成负责生成页面与分发产物；CSS Tree、PostCSS 和 esbuild 用于构建期间的样式处理。第三方组件遵循各自的许可证，素材授权范围见 [素材与第三方声明](THIRD_PARTY_NOTICES.md)。

## 署名与授权

原作：**HenryChan** · [原始仓库](https://github.com/HChen-7419/henry-room-public)

依 [非商业源码许可](LICENSE)，可以非商业使用、修改和再分发；须保留 **HenryChan** 的署名、原始仓库链接和「Henry 的空间」（英文「Henry's Room」）品牌名。公开分发或部署修改版时须标明它不是原作者运营的版本。商业使用须先获得 HenryChan 的书面许可，可通过 [授权联系入口](https://github.com/HChen-7419/henry-room-public/issues/new) 提出联系请求，请勿在公开 Issue 中填写敏感信息。

---

<p align="center">
  <strong>保持好奇 無限进步</strong><br>
  <sub>Built with intention. Refined through use.</sub>
</p>
