# 发布到 GitHub

这台机器上没有 git，也没有 GitHub 凭证，所以仓库目录已经整理好、可以直接推，但**最后一步需要你的账号**。

## 方式 A：你自己推（推荐，1 分钟）

1. 在 GitHub 网页上新建一个空仓库（不要勾选 README / .gitignore / License），名字建议 `dustline`。
2. 装 Git（<https://git-scm.com/download/win>），然后在本目录执行：

```bash
git init
git add .
git commit -m "feat: Dustline MVP 0.3 — 2D roguelike brawler with wall-running parkour and a 3D camera swing"
git branch -M main
git remote add origin https://github.com/<你的用户名>/dustline.git
git push -u origin main
```

3. 打开仓库 → Settings → Pages → Source 选 **GitHub Actions**。
   `.github/workflows/ci.yml` 已经写好：push 到 `main` 会自动跑 typecheck / lint / test / build 并部署到 Pages。

> 首次 push 会要求登录。用 Personal Access Token 当密码（classic token 勾 `repo` + `workflow`）。

## 方式 B：给我一个 PAT，我用 API 建仓并上传

不需要 git：GitHub REST API 可以建仓库、写文件、建 commit。需要你提供：

- **Fine-grained token**，权限：`Contents: Read and write`、`Administration: Read and write`（建仓用）
- 或者 **classic token**，勾 `repo` 和 `workflow`

给我之后我会：建一个 public 仓库 `dustline`、提交全部源码（一次 commit）、设置仓库描述与 topics、启用 Pages。

## 发布前检查清单

- [x] `pnpm typecheck` 通过
- [x] `pnpm test` 26 个用例通过
- [x] `pnpm lint` 无报错
- [x] `pnpm build` 产出 `dist/`
- [x] `LICENSE`（MIT）
- [x] `README.md` 含截图、玩法、架构、路线图
- [x] `docs/DESIGN.md` 架构决策记录
- [x] `.github/workflows/ci.yml` 校验 + Pages 部署
- [ ] 仓库简介与 topics（建仓时填：`game`, `roguelike`, `threejs`, `typescript`, `pixel-art`, `platformer`）
- [ ] 第一条 release（`v0.3.0`）附上 `dist/` 打包
