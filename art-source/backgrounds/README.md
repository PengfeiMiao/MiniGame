# 装箱时刻 · P1 暖阳木桌背景烘焙

`storage_bg_warmdesk.html` 只描述 P1「暖阳木桌」的**纯装饰背景层**（墙面渐变、两处暖光晕、右上太阳圆、木桌面 + 板缝 + 桌沿阴影），用于一次烘焙成 Cocos 运行时贴图，不含任何 UI 或文字；最终页面在 Cocos 中由 `Graphics`/`Sprite`/`Label`/`Tween` 绘制，不依赖网页字体、`backdrop-filter` 或混合模式。

## 重新烘焙

输出 `art-source/renders/storage/bg/storage_bg_warmdesk@1.5x.png`（1080×1920）：

```powershell
& 'C:\Program Files\Google\Chrome\Application\chrome.exe' --headless=new --disable-gpu --hide-scrollbars --no-sandbox --force-device-scale-factor=1.5 --window-size=720,1280 --screenshot='D:\MiniGame\art-source\renders\storage\bg\storage_bg_warmdesk@1.5x.png' 'file:///D:/MiniGame/art-source/backgrounds/storage_bg_warmdesk.html'
Copy-Item 'art-source\renders\storage\bg\storage_bg_warmdesk@1.5x.png' 'prototypes\storage\assets\resources\art\bg\storage_bg_desk@1.5x.png' -Force
```

- 运行时文件：`prototypes/storage/assets/resources/art/bg/storage_bg_desk@1.5x.png`（134,027 B）。
- 烘焙后如文件字节数变化，需同步更新 `art-source/manifests/storage.manifest.json` 中背景纹理的 `bytes`（`packages/art` 校验会比对）。
- 色板来源：`docs/specs/玩法与美术设计-v1.2.md` 与 `docs/preview/redesign/README.md` 的 P1 方案。
