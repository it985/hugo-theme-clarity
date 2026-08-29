---
title: "Shortcodes 示例"
date: 2026-07-25T16:00:00+08:00
draft: false
description: "Hugo Clarity 主题 shortcode 演示"
categories:
  - "项目&分享&教程"
tags:
  - "Hugo"
  - "shortcode"
url: /archives/shortcodes-demo
---

## Alert / Tip / Note

{{< alert type="info" title="信息" >}}
这是 info 提示框。
{{< /alert >}}

{{< tip title="小贴士" >}}
可以用 tip shortcode 放操作建议。
{{< /tip >}}

{{< note title="备注" >}}
备注内容支持 **Markdown**。
{{< /note >}}

## Folding

{{< folding title="点击展开" >}}
折叠面板里的隐藏内容。
{{< /folding >}}

## Link card / Badge / Quote

{{< linkcard url="https://blog.study996.cn/" title="浮生半刻" desc="个人博客" >}}{{< /linkcard >}}

徽章：{{< badge text="Clarity" >}}{{< /badge >}} {{< badge text="Hugo" color="#33aaff33" >}}{{< /badge >}}

{{< quote author="半山灯" >}}
永远相信美好的事情即将发生。
{{< /quote >}}
