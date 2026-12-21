# build-aris

集中管理自定义远程构建产物，通过 GitHub Actions 定期跟踪上游版本并发布到 GitHub Releases，供 `homebrew-aris`、`mise` 等下游使用。

## 已托管项目

| Release Tag  | 上游来源                                                              | 构建目标                                                                                                                                             | Release                                                                  |
| ------------ | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `maple-font` | [subframe7536/maple-font](https://github.com/subframe7536/maple-font) | `maple-mono-normal-snfm-cn`<br>`maple-mono-normal-snfm-cn-unhinted`<br>`maple-mono-normal-snfm-cn-beta`<br>`maple-mono-normal-snfm-cn-unhinted-beta` | [查看下载](https://github.com/Lyaiya/build-aris/releases/tag/maple-font) |
| `libc6`      | `ubuntu-latest` (`apt` `libc6`)                                       | `libc6-linux-x86_64`                                                                                                                                 | [查看下载](https://github.com/Lyaiya/build-aris/releases/tag/libc6)      |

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

在 `projects/<tag>/` 下新建 `manifest.json` 即可自动纳入定时构建（每 6 小时检查一次，也可在 Actions 页面手动触发，勾选 `force` 可强制重编），项目专属的补丁或辅助脚本也可直接放在同目录下：

```json
{
  "tag": "my-project",
  "source": { "type": "github", "value": "owner/repo" },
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

- `tag`：Release tag 名称（需与目录名一致）。
- `source`：上游来源：
  - `type`：`github`（克隆 GitHub Release）或 `cmd`（命令探测版本，不克隆仓库）。
  - `value`：对应 `owner/repo` 或探测版本号的命令。
- `hooks`：可选，项目级生命周期钩子（均可通过 `$PROJECT_DIR` 引用当前项目目录）：
  - `setup`：每个克隆出来的上游版本首次编译前执行一次。
  - `pre_build`：每个目标执行 `build` 前运行。
  - `post_build`：每个目标匹配到产物并复制到 `$ARTIFACT_PATH` 后运行（可用 `$ARTIFACT_PATH`）。
- `targets`：该 tag 下要产出的目标列表（发布产物自动命名为 `<name>-<version><ext>`）：
  - `name`：目标名（同时作为 `latest.json` 的 key 与产物文件名前缀，避免使用 `@` 等会被 GitHub 转义的字符）。
  - `ref`：可选，默认 `latest`（最新正式版），也支持 `prelatest`（最新预发布版）或固定 tag。
  - `build`：在工作目录（`cmd` 来源时为空临时目录）执行的编译命令，可通过 `$PROJECT_DIR` 引用当前项目目录（`projects/<tag>`）下的脚本或资源。
  - `artifact`：编译产物路径（支持 glob）。
