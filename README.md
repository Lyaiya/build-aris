# build-aris

集中管理自定义远程构建产物，通过 GitHub Actions 定期跟踪上游版本并发布到 GitHub Releases，供 `homebrew-aris` 等下游使用。

## 已托管项目

| Release Tag | 上游仓库 | 构建目标 | Release |
| --- | --- | --- | --- |
| `maple-font` | [subframe7536/maple-font](https://github.com/subframe7536/maple-font) | `maple-mono-normal-nfmono-cn`<br>`maple-mono-normal-nfmono-cn-unhinted`<br>`maple-mono-normal-nfmono-cn-beta`<br>`maple-mono-normal-nfmono-cn-unhinted-beta` | [查看下载](https://github.com/Lyaiya/build-aris/releases/tag/maple-font) |

## 使用产物

每个项目对应一个固定 tag 的 Release，包含带版本号的产物包（默认保留最近 5 个版本）和一份记录最新版本的 `latest.json`：

- **版本清单**：`https://github.com/Lyaiya/build-aris/releases/download/<tag>/latest.json`
- **产物下载**：`https://github.com/Lyaiya/build-aris/releases/download/<tag>/<asset>`

`latest.json` 示例：

```json
{
  "my-target": {
    "version": "v1.0.0",
    "asset": "my-target-v1.0.0.zip",
    "sha256": "..."
  }
}
```

## 添加新项目

在 `projects/` 下新建 `<tag>.json` 即可自动纳入定时构建（每 6 小时检查一次，也可在 Actions 页面手动触发，勾选 `force` 可强制重编）：

```json
{
  "tag": "my-project",
  "upstream": "owner/repo",
  "targets": [
    {
      "name": "my-target",
      "ref": "latest",
      "build": "<build command>",
      "artifact": "dist/output-*.zip"
    }
  ]
}
```

- `tag`：Release tag 名称（需与文件名一致）。
- `upstream`：上游 GitHub 仓库（`owner/repo`）。
- `targets`：该 tag 下要产出的目标列表（发布产物自动命名为 `<name>-<version><ext>`）：
  - `name`：目标名（同时作为 `latest.json` 的 key 与产物文件名前缀，避免使用 `@` 等会被 GitHub 转义的字符）。
  - `ref`：可选，默认 `latest`（最新正式版），也支持 `prelatest`（最新预发布版）或固定 tag。
  - `build`：在上游源码目录执行的编译命令。
  - `artifact`：编译产物路径（支持 glob）。
