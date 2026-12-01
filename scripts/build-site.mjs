import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const write = (file, value) => fs.writeFileSync(path.join(root, file), value);
const data = JSON.parse(read('data/content.json'));
const origin = 'https://corradodebari.github.io/';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const topicById = Object.fromEntries(data.topics.map(topic => [topic.id, topic]));
const sectionById = Object.fromEntries(data.sections.map(section => [section.id, section]));
const ids = new Set();

// Persist the local file date with its fingerprint. A fresh Git checkout must
// not silently replace a content date with the checkout timestamp.
for (const post of data.posts) {
  if (ids.has(post.id)) throw new Error('Duplicate content ID: ' + post.id);
  ids.add(post.id);
  if (!sectionById[post.section]) throw new Error('Unknown section: ' + post.section);
  if (!post.topics.every(topic => topicById[topic])) throw new Error('Unknown topic in ' + post.id);
  if (post.thumbnail && post.section !== 'papers') throw new Error('Only Papers may have thumbnails');
  if (post.thumbnail && !fs.existsSync(path.join(root, post.thumbnail))) {
    if (!post.thumbnail.startsWith('images/topics/')) throw new Error('Missing thumbnail: ' + post.thumbnail);
  }
  if (post.sourceFile) {
    const source = path.join(root, post.sourceFile);
    const fingerprint = createHash('sha256').update(fs.readFileSync(source)).digest('hex');
    if (!post.sourceHash || post.sourceHash !== fingerprint) post.updated = fs.statSync(source).mtime.toISOString();
    post.sourceHash = fingerprint;
  }
}
write('data/content.json', JSON.stringify(data, null, 2) + '\n');

// Small, local editorial illustrations for papers without an existing cover.
const colors = ['#b95d43', '#497d77', '#6b6b9b', '#a0793c'];
data.topics.forEach((topic, index) => {
  const color = colors[index % colors.length];
  const nodes = [[74,74],[174,52],[254,112],[146,150],[75,204],[249,208]];
  const lines = [[0,1],[0,3],[1,2],[1,3],[2,5],[3,4],[3,5]];
  const drawing = lines.map(([a,b]) => '<path d="M'+nodes[a].join(' ')+' L'+nodes[b].join(' ')+'"/>').join('');
  const circles = nodes.map(([x,y],i) => '<circle cx="'+x+'" cy="'+y+'" r="'+(i===3?17:9)+'" fill="'+(i===3?color:'#fffaf3')+'"/>').join('');
  write('images/topics/'+topic.id+'.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="300" viewBox="0 0 480 300"><rect width="480" height="300" fill="#f5f0e8"/><path d="M320 0v300M360 0v300M400 0v300M440 0v300M0 260h480" stroke="#e7ded2"/><g stroke="'+color+'" stroke-width="2" fill="none">'+drawing+circles+'</g><text x="26" y="282" font-family="Arial,sans-serif" font-size="12" letter-spacing="2" fill="#75695c">CORRADO DE BARI / PAPERS</text><text x="340" y="80" font-family="Georgia,serif" font-size="45" fill="'+color+'">'+String(index+1).padStart(2,'0')+'</text></svg>');
});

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
    (post.updated ? '<span aria-hidden="true">·</span><time datetime="'+post.updated+'">Updated '+dateLabel(post.updated)+'</time>' : '') +
    (external ? '<span class="post-source">'+esc(new URL(post.url).hostname.replace(/^www\./,''))+' ↗</span>' : '');
  return '<article class="post'+(post.thumbnail?' has-thumbnail':'')+'" data-id="'+post.id+'" data-section="'+post.section+'" data-topics="'+post.topics.join(' ')+'" data-date="'+(post.updated || '')+'">'+
    '<div class="post-copy"><div class="post-meta">'+meta+'</div><h2><a data-content-link="'+post.id+'" href="'+esc(href)+'"'+outbound+'>'+esc(post.title)+'</a></h2>'+
    '<p class="post-description">'+esc(post.description)+'</p><div class="post-topics">'+post.topics.map(topicLink).join('')+'</div></div>'+
    (post.thumbnail?'<a class="post-thumbnail" data-content-link="'+post.id+'" href="'+esc(href)+'"'+outbound+' tabindex="-1" aria-hidden="true"><img src="'+esc(post.thumbnail)+'" alt="" width="480" height="300" loading="lazy" decoding="async"></a>':'')+'</article>';
}
function navigation(active) {
  const link = (id,label,url,icon) => '<a href="'+url+'"'+(active===id?' aria-current="page"':'')+'><span class="nav-icon" aria-hidden="true">'+icon+'</span>'+label+'</a>';
  return '<nav class="sidebar" aria-label="Main navigation"><div class="nav-group primary-nav">'+link('feed','Feed','index.html','≡')+link('topics','Topics','topics.html','#')+'</div><p class="nav-caption">EXPLORE</p><div class="nav-group collection-nav">'+data.sections.map((s,i)=>link(s.id,esc(s.label),s.id+'.html',['▤','⌘','◇','↗','◎'][i])).join('')+'</div><div class="sidebar-bottom"><span class="availability-dot"></span> Ideas into practice.<p>AI, data & the systems<br>that bring them together.</p><a href="mailto:corrado.de.bari@oracle.com">Get in touch ↗</a></div></nav>';
}
function filters(section) {
  return '<form class="filter-bar" id="filters" role="search" hidden><label class="search-field"><span aria-hidden="true">⌕</span><span class="sr-only">Search posts</span><input id="search" type="search" placeholder="Search posts…" autocomplete="off" maxlength="200"></label><details class="topic-filter"><summary>Topics <span id="selected-count"></span><span aria-hidden="true">⌄</span></summary><fieldset><legend>Filter by topic</legend>'+data.topics.map(t=>'<label><input type="checkbox" name="topic" value="'+t.id+'">'+esc(t.title)+'</label>').join('')+'</fieldset></details>'+
    (!section?'<label class="select-field"><span class="sr-only">Filter by section</span><select id="section"><option value="">All sections</option>'+data.sections.filter(s=>s.id!=='channels').map(s=>'<option value="'+s.id+'">'+esc(s.label)+'</option>').join('')+'</select></label>':'')+
    '<label class="select-field sort-field"><span class="sr-only">Sort posts</span><select id="sort"><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="title">Title A–Z</option></select></label></form><div class="results-toolbar"><p id="result-count" role="status" aria-live="polite"></p><button id="clear-filters" class="text-button" type="button" hidden>Clear filters</button></div><div id="active-filters" class="active-filters"></div>';
}
const sorted = [...data.posts].sort((a,b)=>(b.updated||'').localeCompare(a.updated||''));
function collection(section) {
  const posts = sorted.filter(p=>section?p.section===section:p.section!=='channels');
  return filters(section)+'<div id="posts" data-collection="'+(section||'')+'">'+posts.map(card).join('\n')+'</div><div id="empty-state" class="empty-state" hidden><span aria-hidden="true">⌕</span><h2>No posts found</h2><p>Try another topic or a shorter search.</p><button class="outline-button" id="reset-empty" type="button">Clear filters</button></div><button id="load-more" class="load-more" type="button" hidden>Load more posts <span aria-hidden="true">↓</span></button><noscript><p class="notice">All posts are listed below. Enable JavaScript to search and filter them.</p></noscript>';
}
function topicDirectory() {
  return '<label class="topic-search search-field" hidden><span aria-hidden="true">⌕</span><span class="sr-only">Search topics</span><input id="topic-search" type="search" placeholder="Find a topic…"></label><div class="topic-directory">'+data.topics.map((topic,i)=>{
    const count=data.posts.filter(p=>p.topics.includes(topic.id)).length;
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
function page(id,title,description,content,file) {
  const total=data.posts.filter(p=>p.section!=='channels').length;
  const html='<!doctype html>\n<html lang="en"><head>\n'+
    '<!-- Google Analytics: existing property retained on every page. -->\n<script async src="https://www.googletagmanager.com/gtag/js?id=G-FKZH5GRJXL"></script>\n<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag("js",new Date());gtag("config","G-FKZH5GRJXL");</script>\n'+seo(title,description,file)+
    '<link rel="stylesheet" href="theme.css"><script src="theme.js"></script><link rel="stylesheet" href="assets/site.css"><script src="assets/site.js" defer></script></head>\n'+
    '<body class="site" data-page="'+id+'"><a class="skip-link" href="#main">Skip to content</a><header class="site-header"><div class="header-inner"><a class="brand" href="index.html" aria-label="Corrado De Bari — home"><img class="brand-mark" src="io.jpg" alt="" width="44" height="44"><span><strong>Corrado De Bari</strong><small>Developer Evangelist · Generative AI</small></span></a><div class="header-links"><a href="about.html"'+(id==='about'?' aria-current="page"':'')+'>About me</a><a href="https://github.com/corradodebari" target="_blank" rel="noopener noreferrer">GitHub ↗</a></div></div></header>'+
    '<div class="site-layout">'+navigation(id)+'<main id="main" tabindex="-1"><div class="page-heading"><div class="eyebrow">AI, DATA & ENGINEERING</div><div class="heading-line"><h1>'+esc(title)+'</h1>'+(id==='feed'?'<span class="heading-count">'+total+' posts</span>':'')+'</div><p class="page-description">'+esc(description)+'</p></div>'+content+'</main></div><footer class="site-footer"><span>© 2026 Corrado De Bari</span><span>Build. Learn. Share.</span><a href="about.html">About me ↗</a></footer></body></html>\n';
  write(file, html);
}
page('feed','Posts','Papers, projects and ideas from my work in AI. From first principles to working systems.',collection(''),'index.html');
page('topics','Topics','Follow a thread. Explore '+data.topics.length+' topics across AI, data and the platforms behind them.',topicDirectory(),'topics.html');
for(const section of data.sections) page(section.id,section.title,section.description,collection(section.id),section.id+'.html');
page('about','About me','Developer Evangelist · Generative AI Platforms · Solution Architect',read('templates/about.html')+'<section class="about-contact"><h2>Let’s connect</h2>'+read('templates/social.html')+'<p><a href="mailto:corrado.de.bari@oracle.com">corrado.de.bari@oracle.com</a></p><p><a href="https://sessionize.com/corrado-de-bari/" target="_blank" rel="noopener noreferrer">Talks & speaking on Sessionize ↗</a></p></section>','about.html');

// Retain every existing article entry and register the new navigation pages.
let sitemap=read('sitemap.xml');
for(const file of ['topics.html','about.html',...data.sections.map(s=>s.id+'.html')]) {
  if(!sitemap.includes('<loc>'+origin+file+'</loc>')) sitemap=sitemap.replace('</urlset>', '  <url><loc>'+origin+file+'</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>\n</urlset>');
}
sitemap=sitemap.replace(/(<loc>https:\/\/corradodebari.github.io\/<\/loc>\s*<lastmod>)[^<]+/,'$1'+'2026-12-01');
write('sitemap.xml',sitemap);
console.log('Generated 8 pages; preserved '+data.posts.length+' content links, '+data.topics.length+' topics and Google Analytics G-FKZH5GRJXL.');
