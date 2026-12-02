/* ===== API (TheMealDB, ключ не нужен) ===== */
const API = 'https://www.themealdb.com/api/json/v1/1/';

async function get(path) {
  const res = await fetch(API + path);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

const norm = m => ({ id: m.idMeal, name: m.strMeal, thumb: m.strMealThumb });

/* ===== Русские названия ===== */
const RU_CAT = { Beef: 'Говядина', Breakfast: 'Завтрак', Chicken: 'Курица', Dessert: 'Десерты', Goat: 'Козлятина', Lamb: 'Баранина', Miscellaneous: 'Разное', Pasta: 'Паста', Pork: 'Свинина', Seafood: 'Морепродукты', Side: 'Гарниры', Starter: 'Закуски', Vegan: 'Веган', Vegetarian: 'Вегетарианское' };
const RU_AREA = { American: 'Американская', British: 'Британская', Canadian: 'Канадская', Chinese: 'Китайская', Croatian: 'Хорватская', Dutch: 'Голландская', Egyptian: 'Египетская', Filipino: 'Филиппинская', French: 'Французская', Greek: 'Греческая', Indian: 'Индийская', Irish: 'Ирландская', Italian: 'Итальянская', Jamaican: 'Ямайская', Japanese: 'Японская', Kenyan: 'Кенийская', Malaysian: 'Малайзийская', Mexican: 'Мексиканская', Moroccan: 'Марокканская', Polish: 'Польская', Portuguese: 'Португальская', Russian: 'Русская', Spanish: 'Испанская', Thai: 'Тайская', Tunisian: 'Тунисская', Turkish: 'Турецкая', Ukrainian: 'Украинская', Uruguayan: 'Уругвайская', Vietnamese: 'Вьетнамская' };
const ruCat = c => RU_CAT[c] || c;
const ruArea = a => RU_AREA[a] || a;

/* ===== Избранное (localStorage) ===== */
const FAV_KEY = 'recipe-favorites';
function getFavs() {
  try { return JSON.parse(localStorage.getItem(FAV_KEY)) || []; } catch { return []; }
}
const isFav = id => getFavs().some(m => m.id === id);
function toggleFav(meal) {
  const favs = getFavs();
  const next = isFav(meal.id) ? favs.filter(m => m.id !== meal.id) : [...favs, meal];
  try { localStorage.setItem(FAV_KEY, JSON.stringify(next)); } catch {}
  updateCount();
}
function updateCount() {
  document.getElementById('favCount').textContent = getFavs().length;
}

/* ===== Общие кусочки интерфейса ===== */
const $app = document.getElementById('app');
const seen = {}; // id -> meal, для кнопок «сердечко»
const st = { q: '', cat: '', area: '' }; // состояние каталога

const card = m => {
  seen[m.id] = m;
  return `<article class="card">
    <a href="#/recipe/${m.id}"><img src="${m.thumb}/preview" alt="${m.name}" loading="lazy"><h3>${m.name}</h3></a>
    <button class="heart ${isFav(m.id) ? 'on' : ''}" data-fav="${m.id}" aria-label="В избранное">${isFav(m.id) ? '♥' : '♡'}</button>
  </article>`;
};
const cards = list => `<div class="grid">${list.map(card).join('')}</div>`;

const loader = (text = 'Загружаем рецепты…') =>
  `<div class="state"><div class="spinner"></div><p>${text}</p></div>`;
const empty = (title, text, link = '') =>
  `<div class="state"><h2>${title}</h2><p>${text}</p>${link}</div>`;
function errorBox(el, retry) {
  el.innerHTML = empty('Не удалось загрузить данные', 'Проверьте интернет и попробуйте ещё раз.', '<button class="btn" id="retry">Повторить</button>');
  document.getElementById('retry').onclick = retry;
}

/* ===== Главная ===== */
async function homeView() {
  const [cats, popular, hero] = await Promise.all([
    get('categories.php'), get('search.php?f=c'), get('random.php')
  ]);
  const heroImg = hero.meals[0].strMealThumb;
  const areas = ['Italian', 'Japanese', 'Mexican', 'French', 'Indian', 'Chinese', 'Thai', 'Turkish'];
  $app.innerHTML = `
    <section class="hero">
      <div>
        <h1>Найдите, что приготовить сегодня</h1>
        <p>Тысячи рецептов со всего мира: ингредиенты, пошаговая инструкция и видео.</p>
        <form class="search" id="heroSearch">
          <input type="search" id="heroQ" placeholder="Например, pasta или chicken" aria-label="Поиск рецепта">
          <button class="btn">Найти</button>
        </form>
        <button class="btn btn--ghost" id="randomBtn">Случайный рецепт</button>
      </div>
      <img class="hero__img" src="${heroImg}" alt="Блюдо дня">
    </section>
    <section class="section">
      <div class="section__head"><h2>Категории</h2></div>
      <div class="cats">${cats.categories.map(c => `<button class="cat" data-cat="${c.strCategory}"><img src="${c.strCategoryThumb}" alt="" loading="lazy">${ruCat(c.strCategory)}</button>`).join('')}</div>
    </section>
    <section class="section">
      <div class="section__head"><h2>Кухни мира</h2></div>
      <div class="chips">${areas.map(a => `<button class="chip" data-area="${a}">${ruArea(a)}</button>`).join('')}</div>
    </section>
    <section class="section">
      <div class="section__head"><h2>Популярные блюда</h2><a href="#/catalog">Весь каталог</a></div>
      ${cards(popular.meals.slice(0, 8).map(norm))}
    </section>`;
  document.getElementById('heroSearch').onsubmit = e => {
    e.preventDefault();
    Object.assign(st, { q: document.getElementById('heroQ').value.trim(), cat: '', area: '' });
    location.hash = '#/catalog';
  };
  document.getElementById('randomBtn').onclick = async e => {
    e.target.textContent = 'Ищем…';
    try { location.hash = '#/recipe/' + (await get('random.php')).meals[0].idMeal; }
    catch { e.target.textContent = 'Ошибка, повторить'; }
  };
}

/* ===== Каталог ===== */
let lists = null;
async function fetchMeals() {
  const { q, cat, area } = st;
  if (q) { // поиск по названию, затем фильтры на стороне клиента
    let r = (await get('search.php?s=' + encodeURIComponent(q))).meals || [];
    if (cat) r = r.filter(m => m.strCategory === cat);
    if (area) r = r.filter(m => m.strArea === area);
    return r.map(norm);
  }
  const reqs = [];
  if (cat) reqs.push(get('filter.php?c=' + encodeURIComponent(cat)));
  if (area) reqs.push(get('filter.php?a=' + encodeURIComponent(area)));
  if (!reqs.length) reqs.push(get('search.php?f=c'));
  const [a, b] = (await Promise.all(reqs)).map(x => x.meals || []);
  const r = b ? a.filter(m => b.some(n => n.idMeal === m.idMeal)) : a; // пересечение категории и кухни
  return r.map(norm);
}

async function catalogView() {
  if (!lists) {
    const [c, a] = await Promise.all([get('list.php?c=list'), get('list.php?a=list')]);
    lists = { cats: c.meals.map(x => x.strCategory), areas: a.meals.map(x => x.strArea) };
  }
  const opt = (v, sel, label) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${label}</option>`;
  $app.innerHTML = `
    <h1 class="page-title">Каталог рецептов</h1>
    <form class="filters" id="filters">
      <input type="search" id="q" value="${st.q}" placeholder="Поиск по названию (на английском)" aria-label="Поиск">
      <select id="cat" aria-label="Категория">${opt('', st.cat, 'Все категории')}${lists.cats.map(c => opt(c, st.cat, ruCat(c))).join('')}</select>
      <select id="area" aria-label="Кухня">${opt('', st.area, 'Все кухни мира')}${lists.areas.map(a => opt(a, st.area, ruArea(a))).join('')}</select>
      <button class="btn">Найти</button>
      <button type="button" class="btn btn--ghost" id="reset">Сбросить</button>
    </form>
    <div id="results"></div>`;

  const results = document.getElementById('results');
  async function run() {
    results.innerHTML = loader();
    try {
      const meals = await fetchMeals();
      results.innerHTML = meals.length
        ? cards(meals)
        : empty('Ничего не найдено', 'Попробуйте изменить запрос или сбросить фильтры.');
    } catch { errorBox(results, run); }
  }
  const apply = () => {
    st.q = document.getElementById('q').value.trim();
    st.cat = document.getElementById('cat').value;
    st.area = document.getElementById('area').value;
    run();
  };
  document.getElementById('filters').onsubmit = e => { e.preventDefault(); apply(); };
  document.getElementById('cat').onchange = apply;
  document.getElementById('area').onchange = apply;
  document.getElementById('reset').onclick = () => {
    Object.assign(st, { q: '', cat: '', area: '' });
    catalogView().catch(() => errorBox($app, catalogView));
  };
  run();
}

/* ===== Страница рецепта ===== */
async function recipeView(id) {
  const m = (await get('lookup.php?i=' + encodeURIComponent(id))).meals?.[0];
  if (!m) {
    $app.innerHTML = empty('Рецепт не найден', 'Возможно, ссылка устарела.', '<a class="btn" href="#/catalog">В каталог</a>');
    return;
  }
  const meal = norm(m);
  seen[meal.id] = meal;
  const ingr = [];
  for (let i = 1; i <= 20; i++) {
    const name = (m['strIngredient' + i] || '').trim();
    if (name) ingr.push(`<li>${name}<span>${(m['strMeasure' + i] || '').trim()}</span></li>`);
  }
  const steps = m.strInstructions.split(/\r?\n/).map(s => s.trim()).filter(s => s.length > 2);
  $app.innerHTML = `
    <section class="recipe">
      <img class="recipe__img" src="${m.strMealThumb}" alt="${m.strMeal}">
      <div>
        <h1>${m.strMeal}</h1>
        <div class="tags"><span class="tag">${ruCat(m.strCategory)}</span><span class="tag">${ruArea(m.strArea)} кухня</span></div>
        <div class="actions">
          <button class="btn" id="favBtn"></button>
          ${m.strYoutube ? `<a class="btn btn--ghost" href="${m.strYoutube}" target="_blank" rel="noopener">Смотреть видео</a>` : ''}
        </div>
        <p class="note">Названия и инструкции приходят из API на английском языке.</p>
      </div>
    </section>
    <section class="recipe__body">
      <div><h2>Ингредиенты</h2><ul class="ingr">${ingr.join('')}</ul></div>
      <div><h2>Приготовление</h2><ol class="steps">${steps.map(s => `<li>${s}</li>`).join('')}</ol></div>
    </section>`;
  const btn = document.getElementById('favBtn');
  const paint = () => { btn.textContent = isFav(id) ? '♥ В избранном' : '♡ В избранное'; };
  btn.onclick = () => { toggleFav(meal); paint(); };
  paint();
}

/* ===== Избранное ===== */
function favView() {
  const list = getFavs();
  $app.innerHTML = `<h1 class="page-title">Избранное</h1>` + (list.length
    ? cards(list)
    : empty('Пока пусто', 'Нажмите ♡ на карточке рецепта, и он появится здесь.', '<a class="btn" href="#/catalog">Выбрать рецепты</a>'));
}

/* ===== Роутер ===== */
async function route() {
  const [, page = '', arg] = location.hash.slice(1).split('/');
  window.scrollTo(0, 0);
  document.getElementById('nav').classList.remove('open');
  document.querySelectorAll('.nav a').forEach(a => a.classList.toggle('active', a.dataset.page === page));
  $app.innerHTML = loader();
  try {
    if (page === 'catalog') await catalogView();
    else if (page === 'recipe') await recipeView(arg);
    else if (page === 'favorites') favView();
    else await homeView();
  } catch { errorBox($app, route); }
}

/* ===== События ===== */
document.addEventListener('click', e => {
  const heart = e.target.closest('[data-fav]');
  if (heart) { // сердечко на карточке
    toggleFav(seen[heart.dataset.fav]);
    if (location.hash === '#/favorites') return favView();
    const on = isFav(heart.dataset.fav);
    heart.classList.toggle('on', on);
    heart.textContent = on ? '♥' : '♡';
    return;
  }
  const cat = e.target.closest('[data-cat]');
  if (cat) { Object.assign(st, { q: '', cat: cat.dataset.cat, area: '' }); location.hash = '#/catalog'; return; }
  const area = e.target.closest('[data-area]');
  if (area) { Object.assign(st, { q: '', cat: '', area: area.dataset.area }); location.hash = '#/catalog'; }
});
document.getElementById('burger').onclick = () => document.getElementById('nav').classList.toggle('open');
window.addEventListener('hashchange', route);
updateCount();
route();
