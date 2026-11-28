# 尘线 · Dustline

> **横版 2D 肉鸽打斗 +「幽灵行者」式跑酷**：墙跑、墙滑、蹬墙跳、空中冲刺、抓钩。
> 其中一段走廊里镜头会摆进房间的纵深，变成 3D——同一套碰撞、同一套操控，只有"看的方式"变了。
> Three.js + TypeScript + Vite，MIT 开源。

这是 **MVP 0.3**：一条废土走廊、7 个会追人的杂兵、三种武器、血量与受击反馈，以及走到中段时那次镜头翻身。

| 横版 2D | 走廊里的斜视 3D |
| --- | --- |
| ![side](docs/screenshots/side.png) | ![oblique](docs/screenshots/oblique-3d.png) |

## 已经能玩到什么

- **打斗**：J/左键攻击，命中冻结 55ms + 屏幕抖动 + 击退 + 硬直；敌人两下死。
- **跑酷**：跑、跳、二段跳、空中冲刺（贴墙刷新）、**墙跑**（0.8s）、**墙滑**、**蹬墙跳**、**抓钩**（E 拉向发光锚点，松手保留惯性）。
- **武器**：三种，全部数据驱动（`weapons.ts`），换武器 = 换连段、节奏与手感。
- **受击**：5 格血、1.1 秒无敌帧、击退、红闪、暗角闪红；死亡后自动重开本局。
- **敌人**：沿地面追击、贴身接触伤害、被打断硬直；一共 7 只。
- **视角事件**：走廊中段的蓝色区域，镜头从正交侧视平滑摆动成低位透视，露出背景柱列与纵深——**玩法不变**。

## 三把武器

| 武器 | 键 | 特点 |
| --- | --- | --- |
| 武士刀 KATANA | `1` | 三段连击，0.24s 起手，第三段伤害 2、击退 15 |
| 重刃 GREATBLADE | `2` | 两段，0.42s 慢刀，范围大、伤害 2/3、击退 17/24，移动速度压到 28% |
| 手里剑 SHURIKEN | `3` | 远程投射物，0.16s 快速投掷，弹速 21，命中即消失 |

数值全在 `src/gameplay/weapons.ts`，加第四把武器只需要加一个对象，不用改角色代码。

## 快速开始

```bash
pnpm install
pnpm dev        # http://localhost:5173
```

```bash
pnpm typecheck && pnpm test && pnpm lint && pnpm build
```

## 操作

| 按键 | 作用 |
| --- | --- |
| `A` `D` / `←` `→` | 移动 |
| `Space` | 跳跃（空中一次二段跳；贴墙时 = 蹬墙跳） |
| `J` / 鼠标左键 | 攻击 |
| `K` / `Shift` | 冲刺（空中一次，贴墙刷新） |
| `E` | 抓钩：靠近发光锚点 |
| `1` `2` `3` / `Q` | 换武器 |
| `R` | 重开本局 |
| `H` | 帮助 |

调试参数：`?x=9` 从指定位置开始 · `?start=3d` 直接进 3D · `?instant` 跳过镜头过渡 · `?help`

## 架构

```
src/
  main.ts                   装配 + 战斗裁决（命中、受击、hitstop、抖动、投射物）
  camera/CameraRig.ts       双相机 + blend 插值 + 像素吸附 + 屏幕抖动
  render/PixelationPass.ts  270p 离屏渲染 + 双相机交叉溶解 + linear→sRGB
  render/billboard.ts       受光纸片人（受光、投影、alpha 剪影阴影）
  physics/PhysicsWorld.ts   Rapier + 共享运动学控制器（玩家/敌人）+ 墙体探测
  gameplay/
    Player.ts               横版移动 / 墙跑 / 蹬墙跳 / 抓钩 / 武器挥击
    Enemy.ts                追击 / 硬直 / 死亡
    weapons.ts              武器数据表（连段、判定、投射物）
    Projectiles.ts          手里剑池（AABB 命中，无物理体）
    combat.ts               命中盒、重叠判定、玩家/敌人基础数值
    GameMode.ts             视角状态机（flat → tilting → oblique → untilt）
    TriggerZone.ts          蓝色触发体（边沿触发，双向复用）
  world/level.ts            关卡数据（平台链 + 墙面 + 锚点 + 敌人出生点）
  ui/hud.ts                 DOM 覆盖层（血量/敌人/武器/连击/死亡）
```

**唯一真相源**：`GameMode` 持有视角状态，`CameraRig.blend` 是它的派生值。
`Player` 和 `Enemy` 完全不知道有 2D/3D 这回事——它们永远在 XY 平面上打。

## 五个关键技术决定

1. **不做两套游戏。** 一个 `Scene`、一套输入、一套碰撞。视角切换收敛成一个数字 `blend`。
2. **像素化是原生渲染，不是滤镜。** 场景在 480×270 上光栅化，`NearestFilter` 放大。
   后期 UV 量化只是"看起来像像素"，低分辨率渲染才是真的按像素出图。
3. **2D 角色是受光 Mesh。** `THREE.Sprite` 不进光照、不进阴影贴图。
   角色是平行画面的四边形 + `MeshStandardMaterial` + `alphaTest`，外加同样 alpha 测试的
   `customDepthMaterial`，阴影才是像素剪影而不是一个方块。
4. **一个控制器服务所有角色。** `computeColliderMovement(collider, desired)` 显式接收 collider，
   玩家和 7 个敌人共用一个 `KinematicCharacterController`。
   墙体探测也用同一个控制器（`probeWall`），所以"墙"的定义和移动完全一致。
5. **武器是数据，不是分支。** 连段时长、判定窗口、伤害、击退全在 `weapons.ts`；
   `Player` 只负责计时与朝向。

## 路线图

- [x] 双相机穿插 + 像素管线 + 受光纸片人
- [x] 横版移动 / 连击 / 受击 / 敌人 / hitstop
- [x] 幽灵行者式跑酷（墙跑 / 墙滑 / 蹬墙跳 / 抓钩）
- [x] 武器系统（刀 / 重刃 / 手里剑）
- [ ] **v0.4 房间与流程**：清房开门、三层小关、Boss 房、死亡结算
- [ ] **v0.5 肉鸽骨架**：种子、随机词条、局内成长、元进度
- [ ] **v0.6 内容**：废土 → 城市两套题材包（配色/道具/敌人全数据化）
- [ ] **v0.7 表现**：受击顿帧曲线、打击音效、Bloom（`postprocessing` 已装未接线）

## 已知取舍

- 关卡是手摆的一条直线，还不是房间制；清怪没有奖励、没有门。
- 墙跑只在竖直墙面上有效，没有斜面/天花板跑酷。
- 抓钩是"最近的锚点"，没有瞄准；锚点是手工摆的，不参与生成。
- 敌人 AI 只有"追+贴脸"，没有攻击前摇、没有巡逻。
- 包体 4.9 MB（gzip 1.8 MB），大头是 `rapier3d-compat` 内联 WASM；上线前换非 compat 版或延迟加载。

## 参考

- [Ghostrunner](https://www.ghostrunnergame.com/) — 跑酷与一击必杀的动词设计
- [Henrique-Teruya/3d-platform-game](https://github.com/Henrique-Teruya/3d-platform-game) — Three.js + Rapier 的运动学移动与像素级性能预算
- [dimforge/rapier](https://github.com/dimforge/rapier) — `KinematicCharacterController`

## License

[MIT](LICENSE) © 2026 Dustline contributors
