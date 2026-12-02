import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { firstPaperImage } from './paper-images.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const write = (file, value) => fs.writeFileSync(path.join(root, file), value);
const data = JSON.parse(read('data/content.json'));
const origin = 'https://corradodebari.github.io/';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const topicById = Object.fromEntries(data.topics.map(topic => [topic.id, topic]));
const sectionById = Object.fromEntries(data.sections.map(section => [section.id, section]));
const ids = new Set();
const paperOrders = new Set();
const articleCount = updateArticleHeaders();

// Keep source modification metadata separate from verified publication dates.
for (const post of data.posts) {
  if (ids.has(post.id)) throw new Error('Duplicate content ID: ' + post.id);
  ids.add(post.id);
  if (!sectionById[post.section]) throw new Error('Unknown section: ' + post.section);
  if (!post.topics.every(topic => topicById[topic])) throw new Error('Unknown topic in ' + post.id);
  if (post.published && (!/^\d{4}-\d{2}-\d{2}$/.test(post.published) ||
      !Number.isFinite(Date.parse(post.published)) || new Date(post.published).toISOString().slice(0, 10) !== post.published)) {
    throw new Error('Invalid publication date: ' + post.id);
  }
  if (post.published && !post.publicationSource?.url && post.publicationSource?.evidence !== 'author-confirmed') {
    throw new Error('Missing publication source: ' + post.id);
  }
  if (post.section === 'papers') {
    if (!Number.isInteger(post.order) || post.order < 1 || paperOrders.has(post.order)) {
      throw new Error('Missing or duplicate paper order: ' + post.id);
    }
    paperOrders.add(post.order);
  }
  if (post.section === 'papers' && post.sourceFile?.endsWith('.md')) {
    const image = firstPaperImage(read(post.sourceFile));
    if (image && !/^https?:\/\//i.test(image)) {
      post.thumbnail = path.posix.normalize(path.posix.join(path.posix.dirname(post.sourceFile), image));
      post.thumbnailSource = { document: post.sourceFile, image };
    } else if (!image) {
      post.thumbnail = null;
      post.thumbnailSource = { document: post.sourceFile, image: null };
    } else if (post.thumbnailSource?.image !== image) {
      throw new Error('Refresh remote thumbnail for ' + post.id);
    }
  }
  if (post.thumbnail && post.section !== 'papers') throw new Error('Only Papers may have thumbnails');
  if (post.thumbnail && !fs.existsSync(path.join(root, post.thumbnail))) {
    throw new Error('Missing thumbnail: ' + post.thumbnail);
  }
  if (post.sourceFile) {
    const source = path.join(root, post.sourceFile);
    const fingerprint = createHash('sha256').update(fs.readFileSync(source)).digest('hex');
    if (!post.sourceHash || post.sourceHash !== fingerprint) post.updated = fs.statSync(source).mtime.toISOString();
    post.sourceHash = fingerprint;
  }
}
write('data/content.json', JSON.stringify(data, null, 2) + '\n');

const dateLabel = iso => new Intl.DateTimeFormat('en-GB', {day:'numeric', month:'short', year:'numeric',timeZone:'Europe/Rome'}).format(new Date(iso));
function topicLink(id) {
  return '<a class="topic-tag" data-topic-link="'+esc(id)+'" href="index.html?topic='+encodeURIComponent(id)+'">'+esc(topicById[id].title)+'</a>';
}
function card(post) {
  const section = sectionById[post.section];
  const external = !post.url.startsWith(origin);
  const href = external ? post.url : post.url.slice(origin.length);
  const outbound = external ? ' target="_blank" rel="noopener noreferrer"' : '';
  const meta = '<a class="post-kind" href="'+post.section+'.html">'+esc(post.subtype || section.label)+'</a>' +
    (post.published ? '<span aria-hidden="true">·</span><time datetime="'+post.published+'">Published '+dateLabel(post.published)+'</time>' : '') +
    (external ? '<span class="post-source">'+esc(new URL(post.url).hostname.replace(/^www\./,''))+' ↗</span>' : '');
  return '<article class="post'+(post.thumbnail?' has-thumbnail':'')+'" data-id="'+post.id+'" data-section="'+post.section+'" data-topics="'+post.topics.join(' ')+'" data-date="'+(post.published || '')+'">'+
    '<div class="post-copy"><div class="post-meta">'+meta+'</div><h2><a data-content-link="'+post.id+'" href="'+esc(href)+'"'+outbound+'>'+esc(post.title)+'</a></h2>'+
    '<p class="post-description">'+esc(post.description)+'</p><div class="post-topics">'+post.topics.map(topicLink).join('')+'</div></div>'+
    (post.thumbnail?'<a class="post-thumbnail" data-content-link="'+post.id+'" href="'+esc(href)+'"'+outbound+' tabindex="-1" aria-hidden="true"><img src="'+esc(post.thumbnail)+'" alt="" width="480" height="300" loading="lazy" decoding="async"></a>':'')+'</article>';
}
function navigation(active) {
  const link = (id,label,url,icon) => '<a href="'+url+'"'+(active===id?' aria-current="page"':'')+'><span class="nav-icon" aria-hidden="true">'+icon+'</span>'+label+'</a>';
  return '<nav class="sidebar" aria-label="Main navigation"><div class="nav-group primary-nav">'+link('feed','Feed','index.html','≡')+link('topics','Topics','topics.html','#')+'</div><p class="nav-caption">EXPLORE MY ACTIVITIES</p><div class="nav-group collection-nav">'+data.sections.map((s,i)=>link(s.id,esc(s.label),s.id+'.html',['▤','⌘','◇','◎'][i])).join('')+'</div><div class="sidebar-bottom"><span class="availability-dot"></span> Ideas into practice.<p>AI, data & the systems<br>that bring them together.</p><a href="mailto:corrado.de.bari@oracle.com">Get in touch ↗</a></div></nav>';
}
function collectionLabels(section) {
  return {
    projects: { search: 'Search Projects', singular: 'project', plural: 'projects' },
    training: { search: 'Search Training', singular: 'training course', plural: 'training courses' },
    initiatives: { search: 'Search Initiatives', singular: 'initiative', plural: 'initiatives' }
  }[section] || { search: 'Search posts', singular: 'post', plural: 'posts' };
}
function filters(section) {
  const { search: searchLabel, plural: noun } = collectionLabels(section);
  return '<form class="filter-bar" id="filters" role="search" hidden><label class="search-field"><span aria-hidden="true">⌕</span><span class="sr-only">'+searchLabel+'</span><input id="search" type="search" placeholder="'+searchLabel+'…" autocomplete="off" maxlength="200"></label><details class="topic-filter"><summary>Topics <span id="selected-count"></span><span aria-hidden="true">⌄</span></summary><fieldset><legend>Filter by topic</legend>'+data.topics.map(t=>'<label><input type="checkbox" name="topic" value="'+t.id+'">'+esc(t.title)+'</label>').join('')+'</fieldset></details>'+
    '<label class="select-field sort-field"><span class="sr-only">Sort '+noun+'</span><select id="sort">'+(section==='papers'?'<option value="original">Original order</option>':'')+'<option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="title">Title A–Z</option></select></label></form><div class="results-toolbar"><p id="result-count" role="status" aria-live="polite"></p><button id="clear-filters" class="text-button" type="button" hidden>Clear filters</button></div><div id="active-filters" class="active-filters"></div>';
}
function collection(section) {
  const posts = data.posts.filter(p=>p.section===section).sort(section==='papers'
    ? (a,b)=>a.order-b.order
    : (a,b)=>(b.published||'').localeCompare(a.published||''));
  const { singular, plural: noun } = collectionLabels(section);
  return filters(section)+'<div id="posts" data-collection="'+(section||'')+'" data-item-singular="'+singular+'" data-item-plural="'+noun+'">'+posts.map(card).join('\n')+'</div><div id="empty-state" class="empty-state" hidden><span aria-hidden="true">⌕</span><h2>No '+noun+' found</h2><p>Try another topic or a shorter search.</p><button class="outline-button" id="reset-empty" type="button">Clear filters</button></div><button id="load-more" class="load-more" type="button" hidden>Load more '+noun+' <span aria-hidden="true">↓</span></button><noscript><p class="notice">All '+noun+' are listed below. Enable JavaScript to search and filter them.</p></noscript>';
}
function topicDirectory() {
  return '<label class="topic-search search-field" hidden><span aria-hidden="true">⌕</span><span class="sr-only">Search topics</span><input id="topic-search" type="search" placeholder="Find a topic…"></label><div class="topic-directory">'+data.topics.map((topic,i)=>{
    const count=data.posts.filter(p=>p.section==='papers' && p.topics.includes(topic.id)).length;
    return '<a class="topic-card" href="index.html?topic='+topic.id+'" data-topic-link="'+topic.id+'"><div class="topic-card-meta"><span class="topic-number">'+String(i+1).padStart(2,'0')+'</span><span>'+count+' '+(count===1?'post':'posts')+' ↗</span></div><h2>'+esc(topic.title)+'</h2><p>'+esc(topic.description)+'</p></a>';
  }).join('')+'</div><p id="topics-empty" class="empty-state" role="status" hidden>No topics match your search.</p>';
}
function seo(title,description,file) {
  let head=read('templates/seo.html');
  const url=origin+(file==='index.html'?'':file);
  head=head.replace(/<title>[^<]+<\/title>/,'<title>'+esc(title)+' — Corrado De Bari</title>');
  for(const name of ['description','og:description','twitter:description']) head=head.replace(new RegExp('(<meta (?:name|property)="'+name+'" content=")[^"]*'), '$1'+esc(description));
  for(const name of ['og:title','twitter:title']) head=head.replace(new RegExp('(<meta (?:name|property)="'+name+'" content=")[^"]*'), '$1'+esc(title)+' — Corrado De Bari');
  head=head.replace(/(<link rel="canonical" href=")[^"]*/, '$1'+url).replace(/(<meta property="og:url" content=")[^"]*/, '$1'+url);
  return head;
}
function socialLinks(location) {
  return read('templates/social.html').replaceAll('__SOCIAL_ID__', location);
}
function header(id) {
  const paper = id === 'paper';
  return '<header class="'+(paper?'site ':'')+'site-header"'+(paper?' data-page="paper"':'')+'><div class="header-inner"><a class="brand" href="index.html" aria-label="Corrado De Bari — home"><span class="brand-portrait"><img class="brand-mark" src="io.jpg" alt="" width="76" height="76"></span><span><strong>Corrado De Bari</strong><small>Developer Evangelist · Generative AI</small></span></a><div class="header-links">'+(paper?'<a class="header-home" href="index.html"><span aria-hidden="true">←</span> Home</a>':'')+'<a href="about.html"'+(id==='about'?' aria-current="page"':'')+'>About me</a>'+((id==='feed'||paper)?'<div class="header-social">'+socialLinks('header')+'</div>':'<a class="header-github" href="https://github.com/corradodebari" target="_blank" rel="noopener noreferrer">GitHub ↗</a>')+'</div></div></header>';
}
function page(id,title,description,content,file) {
  const total=data.posts.filter(p=>p.section==='papers').length;
  const html='<!doctype html>\n<html lang="en"><head>\n'+
    '<!-- Google Analytics: existing property retained on every page. -->\n<script async src="https://www.googletagmanager.com/gtag/js?id=G-FKZH5GRJXL"></script>\n<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag("js",new Date());gtag("config","G-FKZH5GRJXL");</script>\n'+seo(title,description,file)+
    '<link rel="stylesheet" href="theme.css"><script src="theme.js"></script><link rel="stylesheet" href="assets/site.css"><script src="assets/site.js" defer></script></head>\n'+
    '<body class="site" data-page="'+id+'"><a class="skip-link" href="#main">Skip to content</a>'+header(id)+
    '<div class="site-layout">'+navigation(id)+'<main id="main" tabindex="-1"><div class="page-heading"><div class="eyebrow">AI, DATA & ENGINEERING</div><div class="heading-line"><h1>'+esc(title)+'</h1>'+(id==='feed'?'<span class="heading-count">'+total+' posts</span>':'')+'</div><p class="page-description">'+esc(description)+'</p></div>'+content+'</main></div><footer class="site-footer"><span>© 2026 Corrado De Bari</span><span>Build. Learn. Share.</span><a href="about.html">About me ↗</a></footer></body></html>\n';
  write(file, html);
}
page('feed','Posts','Papers and practical guides from my work in AI. From first principles to working systems.',collection('papers'),'index.html');
page('topics','Topics','Follow a thread. Explore '+data.topics.length+' topics across AI, data and the platforms behind them.',topicDirectory(),'topics.html');
for(const section of data.sections) page(section.id,section.title,section.description,collection(section.id),section.id+'.html');
page('about','About me','Developer Evangelist · Generative AI Platforms · Solution Architect',read('templates/about.html')+'<section class="about-contact"><h2>Let’s connect</h2>'+socialLinks('about')+'<p><a href="mailto:corrado.de.bari@oracle.com">corrado.de.bari@oracle.com</a></p><p><a href="https://sessionize.com/corrado-de-bari/" target="_blank" rel="noopener noreferrer">Talks & speaking on Sessionize ↗</a></p></section>','about.html');

// Retain every existing article entry and register the new navigation pages.
let sitemap=read('sitemap.xml');
for(const file of ['topics.html','about.html',...data.sections.map(s=>s.id+'.html')]) {
  if(!sitemap.includes('<loc>'+origin+file+'</loc>')) sitemap=sitemap.replace('</urlset>', '  <url><loc>'+origin+file+'</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>\n</urlset>');
}
sitemap=sitemap.replace(/(<loc>https:\/\/corradodebari.github.io\/<\/loc>\s*<lastmod>)[^<]+/,'$1'+'2026-12-02');
write('sitemap.xml',sitemap);
console.log('Updated '+articleCount+' paper headers. Generated 7 pages; preserved '+data.posts.length+' content links, '+data.topics.length+' topics and Google Analytics G-FKZH5GRJXL.');

// Add the shared header to every local Markdown article, including older links.
// Generated blocks are replaced in place; article content and scripts stay intact.
function updateArticleHeaders() {
  let count = 0;
  for (const file of fs.readdirSync(root).filter(file => file.endsWith('.html'))) {
    const original = read(file);
    if (!/const\s+mdUrl\s*=/.test(original)) continue;
    count++;
    const assets = '<!-- Shared paper assets: start -->\n<link rel="stylesheet" href="assets/site.css">\n<script src="assets/site.js" defer></script>\n<!-- Shared paper assets: end -->';
    const banner = '<!-- Shared paper header: start -->\n'+header('paper')+'\n<!-- Shared paper header: end -->';
    let html = original;
    html = html.includes('<!-- Shared paper assets: start -->')
      ? html.replace(/<!-- Shared paper assets: start -->[\s\S]*?<!-- Shared paper assets: end -->/, assets)
      : html.replace('</head>', assets+'\n</head>');
    html = html.replace(/<body([^>]*)>/, (tag, attributes) => {
      if (!/\bclass=/.test(attributes)) attributes += ' class="paper-page"';
      else attributes = attributes.replace(/class="([^"]*)"/, (_, value) => 'class="'+[...new Set([...value.split(/\s+/), 'paper-page'])].join(' ')+'"');
      if (!/\bdata-page=/.test(attributes)) attributes += ' data-page="paper"';
      return '<body'+attributes+'>';
    });
    html = html.includes('<!-- Shared paper header: start -->')
      ? html.replace(/<!-- Shared paper header: start -->[\s\S]*?<!-- Shared paper header: end -->/, banner)
      : html.replace(/<body[^>]*>/, tag => tag+'\n'+banner);
    if (html !== original) write(file, html);
  }
  return count;
}
