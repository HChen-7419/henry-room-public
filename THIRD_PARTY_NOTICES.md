# 素材与第三方许可

## 随项目授权的素材

原作：**HenryChan** · [原始仓库](https://github.com/HChen-7419/henry-room-public)

下列文件可以按项目的 [非商业源码许可](LICENSE) 随本项目使用或再分发：

- `.github/assets/readme-cover-light.svg`、`.github/assets/readme-cover-dark.svg`：公开版 README 封面。
- `.github/assets/screenshots/`：使用公开版样稿截取的运行截图。
- `public/cover.png`、`public/favicon.svg`：公开版分享图和站点图标。
- `src/content/posts/`：为公开版编写的示例文章与译文。

该许可不延伸至原站的文章、独立教程、未列出的标识或其他品牌素材。站点采用设备已有的系统字体，不分发字体文件。

## 第三方依赖

| 组件 | 用途 | 许可 |
| --- | --- | --- |
| Astro、Astro RSS、Astro Sitemap、Astro Markdown Sätteri | 页面、订阅源、站点地图和 Markdown | MIT |
| CSS Tree、PostCSS | 样式处理 | MIT |
| esbuild | 构建时 CSS 压缩 | MIT |

第三方组件及其传递依赖不由本项目重新授权。依赖安装版本见 `package-lock.json`，相应版权声明及许可随各依赖分发。构建产物在 `licenses/` 中保留了 Astro 和 Vite 客户端运行代码的第三方许可。
