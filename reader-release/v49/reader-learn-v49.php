<?php
declare(strict_types=1);
ini_set('display_errors','0');
if(strtolower($_SERVER['HTTP_HOST']??'')!=='practice-ave.claua.de'||!in_array($_SERVER['HTTPS']??'',['on','1'],true)){http_response_code(403);exit;}
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store, private');
header('Pragma: no-cache');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: no-referrer');
header('X-Robots-Tag: noindex, nofollow');
header("Content-Security-Policy: default-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; frame-ancestors 'none'; script-src 'self'; style-src 'self'; connect-src 'self'");
?><!DOCTYPE html>
<html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#edf7f5"><meta name="robots" content="noindex,nofollow">
<title>AVE Reader · 考研英语一</title>
<link rel="stylesheet" href="/reader-learn-v49.css">
<script defer src="/reader-learn-v49.js"></script>
</head><body>
<div class="app">
<header class="site-header">
  <div class="brand"><div class="brand-icon" aria-hidden="true">A</div><div><p class="eyebrow">PRIVATE READING · ENGLISH I</p><h1>英语一阅读训练</h1></div></div>
  <span class="version">AVE · V4.9</span>
</header>
<main>
<section class="gate card" id="gate">
  <div class="lead-icon" aria-hidden="true">✦</div>
  <p class="eyebrow">仅限本人使用</p>
  <h2>进入你的阅读空间</h2>
  <p class="hint">输入初始化时保存的完整 <strong>learner</strong> 令牌。令牌仅用于本次页面会话，不会写入浏览器存储。</p>
  <form id="login-form" autocomplete="off">
    <label for="token">学习者访问令牌</label>
    <div class="password-wrap"><input id="token" name="access-token" type="password" pattern="[0-9a-f]{64}" minlength="64" maxlength="64" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="粘贴完整的64位令牌" required><button class="show" type="button" id="reveal" aria-label="显示或隐藏令牌">显示</button></div>
    <button type="submit" class="primary wide" id="login-btn">验证并进入</button>
  </form>
  <p class="inline-state" role="status" id="login-message">连接至 AVE 私有 MySQL，不调用旧 Cloudflare KV。</p>
  <p class="small-link"><a href="/reader-auth-check-v48.php">遇到登录问题？使用身份认证诊断</a></p>
</section>

<section id="dashboard" hidden>
 <div class="hello"><div><p class="eyebrow">LEARNER DASHBOARD</p><h2>今日学习</h2><p class="soft">仅显示服务器已确认的学情；未审校的题目不会自动发放。</p></div><button id="logout" class="text-button">退出</button></div>
 <div class="stats">
  <article class="stat"><span class="stat-label">当前训练档位</span><strong id="level">—</strong><span class="stat-extra">自适应等级</span></article>
  <article class="stat"><span class="stat-label">可用正式试卷</span><strong id="available">—</strong><span class="stat-extra">已通过质量门禁</span></article>
 </div>
 <section class="card state-panel" aria-live="polite"><div class="panel-top"><span id="gate-icon" class="round-icon">◌</span><div><p class="eyebrow">发卷与数据状态</p><h3 id="decision-title">读取中</h3></div></div><p id="decision-message" class="soft">正在连接主机…</p><p id="decision-code" class="code-hint" hidden></p></section>
 <section class="card latest-panel"><div class="section-title"><h3>我的试卷</h3><span class="pill" id="latest-state">尚无记录</span></div><p id="latest-description" class="soft">正在查询最近一套试卷。</p><button type="button" id="latest-action" class="primary wide" disabled>暂无可继续的试卷</button></section>
 <div class="action-line"><button type="button" id="refresh" class="secondary">刷新学习状态</button><a class="utility" href="/reader-auth-check-v48.php">连接诊断</a></div>
</section>

<section id="workout" hidden>
 <div class="workout-head"><button type="button" id="back-study" class="back">‹ 返回概览</button><span id="workout-level" class="pill">ENGLISH I</span></div>
 <section class="card passage"><p class="eyebrow">READING COMPREHENSION</p><h2 id="passage-title">阅读材料</h2><p class="soft" id="passage-meta">五道四选一阅读题</p><article class="article-text" id="article-text" lang="en"></article><p class="selection-tip">📍 可以长按选取原文，之后在对应题目下点击「关联选中原文」。</p></section>
 <div class="questions" id="question-list"></div>
 <section class="card submit-panel"><div class="answer-progress"><div><strong id="answered-count">0/5</strong><span> 已作答</span></div><span id="saved-message" role="status">未修改</span></div><div class="progress-track"><span id="progress-fill"></span></div><div class="button-pair"><button type="button" class="secondary" id="save-draft">保存进度</button><button type="button" class="primary" id="submit">确认交卷</button></div><p class="soft micro">交卷后不可修改答案；解析只有正式交卷后才显示。</p></section>
</section>

<section id="review" hidden>
 <div class="workout-head"><button type="button" id="back-review" class="back">‹ 返回概览</button><span class="pill">已交卷</span></div>
 <section class="card review-header"><p class="eyebrow">PAPER REVIEW</p><h2>本次成绩</h2><p class="score" id="score">—</p><p class="soft" id="review-note">解析与参考证据仅在交卷后显示。</p></section>
 <div class="questions" id="review-list"></div>
 <section class="card translations"><details id="translations"><summary>逐句翻译与核心词汇</summary><div id="translation-list"></div></details></section>
</section>
</main>
<footer class="footer">AVE READER · 本地会话不持久化访问令牌 · <a href="/reader-v48.php">专业审校工作台</a></footer>
</div>
</body></html>
