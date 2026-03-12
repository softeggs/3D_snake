# 3D Snake

一个零构建的 Three.js 3D 贪吃蛇原型。

## 运行

任选一种：

```bash
cd 3d-snake
python3 -m http.server 8000
# 然后打开 http://localhost:8000
```

或

```bash
cd 3d-snake
npx serve .
```

## 操作

- `W / S / A / D`：前后左右
- `Q / E`：上 / 下
- `Space`：暂停
- `R`：重新开始

## 当前实现

- 3D 立方体边界空间
- 六方向栅格移动
- 吃食物增长 + 加速
- 身体碰撞 / 越界失败
- 分数、长度、速度 HUD
- 跟随式第三人称摄像机

## 后续可迭代

- 难度分级
- 关卡/障碍物
- 音效与粒子特效
- 移动端触控适配
- 计时 / 生存模式
