(function () {
  'use strict';
  var page = document.body.dataset.page;
  function track(event, parameters) {
    if (typeof window.gtag === 'function') window.gtag('event', event, Object.assign({page_section: page}, parameters));
  }
  document.addEventListener('click', function (event) {
    var link = event.target.closest('a');
    if (link && link.dataset.contentLink) {
      var article = link.closest('.post');
      track('select_content', {content_type: article.dataset.section, item_id: link.dataset.contentLink});
    } else if (link && link.dataset.topicLink) {
      track('select_topic', {topic_id: link.dataset.topicLink});
    } else if (link && (link.closest('.sidebar') || link.closest('.header-links'))) {
      track('site_navigation', {destination: link.getAttribute('href')});
    }
    if (event.target.closest('.theme-toggle')) track('change_theme', {theme: document.documentElement.dataset.theme});
  });

  var directorySearch = document.getElementById('topic-search');
  if (directorySearch) {
    directorySearch.parentElement.hidden = false;
    directorySearch.addEventListener('input', function () {
      var term = directorySearch.value.trim().toLowerCase();
      var shown = 0;
      document.querySelectorAll('.topic-card').forEach(function (card) {
        card.hidden = !card.textContent.toLowerCase().includes(term);
        if (!card.hidden) shown++;
      });
      document.getElementById('topics-empty').hidden = shown > 0;
    });
  }

  var container = document.getElementById('posts');
  if (!container) return;
  var itemSingular = container.dataset.itemSingular || (container.dataset.collection === 'projects' ? 'project' : 'post');
  var itemPlural = container.dataset.itemPlural || (container.dataset.collection === 'projects' ? 'projects' : 'posts');
  var cards = Array.from(container.querySelectorAll('.post'));
  var form = document.getElementById('filters');
  var search = document.getElementById('search');
  var section = document.getElementById('section');
  var sort = document.getElementById('sort');
  var defaultSort = sort.options[0].value;
  var checks = Array.from(form.querySelectorAll('input[name="topic"]'));
  var topicDetails = form.querySelector('details');
  var count = document.getElementById('result-count');
  var clear = document.getElementById('clear-filters');
  var more = document.getElementById('load-more');
  var active = document.getElementById('active-filters');
  var limit = 12;
  var timer;
  form.hidden = false;
  cards.forEach(function (card, index) {
    card._position = index;
    card._search = card.textContent.toLowerCase();
    card._title = card.querySelector('h2').textContent;
    card._topics = card.dataset.topics.split(' ');
  });
  function selectedTopics() { return checks.filter(function (c) {return c.checked;}).map(function (c) {return c.value;}); }
  function restore() {
    var params = new URLSearchParams(location.search);
    search.value = (params.get('q') || '').slice(0, 200);
    checks.forEach(function (check) {check.checked = params.getAll('topic').includes(check.value);});
    if (section) section.value = params.get('section') || '';
    if (section && section.selectedIndex < 0) section.value = '';
    sort.value = Array.from(sort.options).some(function (option) {return option.value === params.get('sort');}) ? params.get('sort') : defaultSort;
    limit = 12;
    render();
  }
  function updateUrl(push) {
    var url = new URL(location.href);
    ['q','topic','section','sort'].forEach(function (key) {url.searchParams.delete(key);});
    if (search.value.trim()) url.searchParams.set('q',search.value.trim());
    selectedTopics().forEach(function (topic) {url.searchParams.append('topic',topic);});
    if (section && section.value) url.searchParams.set('section',section.value);
    if (sort.value !== defaultSort) url.searchParams.set('sort',sort.value);
    if (url.href !== location.href) history[push ? 'pushState' : 'replaceState']({},'',url);
  }
  function render() {
    var topics = selectedTopics();
    var query = search.value.trim().toLowerCase();
    var matches = cards.filter(function (card) {
      return (!query || card._search.includes(query)) &&
        (!section || !section.value || card.dataset.section === section.value) &&
        (!topics.length || topics.some(function (topic) {return card._topics.includes(topic);}));
    });
    matches.sort(function (a,b) {
      if (sort.value === 'original') return a._position-b._position;
      if (sort.value === 'title') return a._title.localeCompare(b._title,'en');
      if (!a.dataset.date && b.dataset.date) return 1;
      if (a.dataset.date && !b.dataset.date) return -1;
      var comparison = a.dataset.date.localeCompare(b.dataset.date);
      return (sort.value === 'oldest' ? comparison : -comparison) || a._position-b._position;
    });
    cards.forEach(function (card) {card.hidden = true;});
    matches.forEach(function (card,index) {card.hidden=index>=limit;container.appendChild(card);});
    count.textContent = matches.length === 0 ? '0 '+itemPlural : 'Showing '+Math.min(limit,matches.length)+' of '+matches.length+' '+(matches.length === 1 ? itemSingular : itemPlural);
    document.getElementById('empty-state').hidden = matches.length > 0;
    more.hidden = matches.length <= limit;
    more.textContent = 'Load more '+itemPlural+' ('+Math.max(0,matches.length-limit)+') ↓';
    clear.hidden = !query && !topics.length && !(section && section.value) && sort.value === defaultSort;
    document.getElementById('selected-count').textContent = topics.length ? '('+topics.length+')' : '';
    active.replaceChildren();
    checks.filter(function (c) {return c.checked;}).forEach(function (check) {
      var button=document.createElement('button');
      button.type='button';button.className='filter-chip';
      var label=check.parentElement.textContent.trim();
      button.textContent=label+' ×';button.setAttribute('aria-label','Remove topic: '+label);
      button.addEventListener('click',function () {check.checked=false;change(true);topicDetails.querySelector('summary').focus();});
      active.appendChild(button);
    });
    return matches.length;
  }
  function change(push, eventName) {
    limit=12;
    var total=render();
    updateUrl(push);
    track(eventName || 'filter_posts', {topic_ids:selectedTopics().join(','),content_type:section?section.value:container.dataset.collection,sort_order:sort.value,result_count:total,query_length:search.value.trim().length});
  }
  function reset() {
    clearTimeout(timer);
    search.value='';checks.forEach(function (c) {c.checked=false;});
    if(section)section.value='';
    sort.value=defaultSort;change(true);search.focus();
  }
  checks.forEach(function (check) {check.addEventListener('change',function () {change(true);});});
  if(section)section.addEventListener('change',function () {change(true);});
  sort.addEventListener('change',function () {change(true);});
  search.addEventListener('input',function () {
    clearTimeout(timer);limit=12;render();
    timer=setTimeout(function () {change(false,'search_posts');},400);
  });
  form.addEventListener('submit',function (event) {event.preventDefault();clearTimeout(timer);change(false,'search_posts');});
  clear.addEventListener('click',reset);
  document.getElementById('reset-empty').addEventListener('click',reset);
  more.addEventListener('click',function () {
    var previous=limit;limit+=12;render();
    var visible=Array.from(container.querySelectorAll('.post:not([hidden])'));
    var firstNew=visible[previous];
    if(firstNew)firstNew.querySelector('h2 a').focus({preventScroll:true});
    track('load_more_posts',{visible_count:visible.length});
  });
  document.addEventListener('click',function (event) {
    if(!topicDetails.contains(event.target))topicDetails.open=false;
  });
  document.addEventListener('keydown',function (event) {
    if(event.key==='Escape' && topicDetails.open){topicDetails.open=false;topicDetails.querySelector('summary').focus();}
  });
  window.addEventListener('popstate',function () {clearTimeout(timer);restore();});
  restore();
})();
