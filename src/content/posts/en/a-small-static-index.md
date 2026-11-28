---
title: 'A small static search index'
description: 'Put the searchable details in a static file and let the browser do the rest.'
pubDate: 2026-11-25
category: 技术
tags: [Astro, 搜索, 写作]
cover: c3
locale: en
translationKey: a-small-static-index
---

For a site with a handful of articles, the first search decision is what to make findable. Titles, tags, and a short description already answer most questions.

## One source, two outputs

The build already reads each article. It can emit a small index in the same pass, without asking another service for the same data whenever someone opens search.

```js
const searchable = ({ title, tags, description }) =>
  [title, ...tags, description].join(' ').toLowerCase();
```

## Relevance before activity

There is no need to lead with a list of trends. Tolerating different letter cases, showing matches while someone types, and describing an empty result are more useful.

## Try the shortest path first

Search for a tag that really exists, open the first result, and go back to the list. If those three actions feel continuous, this small index has a reason to stay.
