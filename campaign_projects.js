/* National development projects for the Novaria country simulator. */
(function (root) {
  'use strict';

  const PROJECTS = Object.freeze({
    industry: {
      name: 'Промышленная модернизация', icon: '🏭',
      description: 'Обновление производств, повышение выпуска и создание рабочих мест.',
      cost: 1200, months: 10, effect: 'Промышленность +4, занятость +1,2, ВВП +0,45%.',
      apply(S, scale) {
        S.industry = clamp(S.industry + 4 * scale);
        S.employment = clamp(S.employment + 1.2 * scale);
        S.gdp = positive(S.gdp) * (1 + 0.0045 * scale);
      }
    },
    university: {
      name: 'Национальная образовательная программа', icon: '🎓',
      description: 'Подготовка специалистов, университетские лаборатории и техническое образование.',
      cost: 950, months: 9, effect: 'Технологии +7, образование +2, занятость +0,6.',
      apply(S, scale) {
        S.tech = clamp(S.tech + 7 * scale);
        S.education = clamp(S.education + 2 * scale);
        S.employment = clamp(S.employment + 0.6 * scale);
      }
    },
    energy: {
      name: 'Энергетическая независимость', icon: '⚡',
      description: 'Модернизация электросетей и развитие собственной энергетики.',
      cost: 1450, months: 12, effect: 'Энергия +20, топливо +3, инфраструктура +1,5.',
      apply(S, scale) {
        S.energy = clamp(S.energy + 20 * scale);
        S.fuel = clamp(S.fuel + 3 * scale);
        for (const region of safeRegions(S)) region.infra = clamp(region.infra + 1.5 * scale);
      }
    },
    agriculture: {
      name: 'Продовольственная безопасность', icon: '🌾',
      description: 'Сельскохозяйственная техника, хранение урожая и поддержка фермеров.',
      cost: 780, months: 8, effect: 'Продовольствие +20, занятость +0,4, производительность регионов растёт.',
      apply(S, scale) {
        S.food = clamp(S.food + 20 * scale);
        S.employment = clamp(S.employment + 0.4 * scale);
        for (const region of safeRegions(S)) {
          region.productivity = Math.min(1.5, finite(region.productivity, 0.75) + 0.025 * scale);
        }
      }
    },
    transport: {
      name: 'Национальная транспортная сеть', icon: '🚆',
      description: 'Ремонт дорог, железнодорожные узлы и логистика между регионами.',
      cost: 1150, months: 10, effect: 'Инфраструктура +5 во всех регионах, занятость +1.',
      apply(S, scale) {
        for (const region of safeRegions(S)) region.infra = clamp(region.infra + 5 * scale);
        S.employment = clamp(S.employment + 1 * scale);
      }
    },
    healthcare: {
      name: 'Современная система здравоохранения', icon: '🏥',
      description: 'Медицинское оборудование, региональные клиники и доступность лечения.',
      cost: 900, months: 9, effect: 'Здравоохранение +2, одобрение +3, стабильность +2.',
      apply(S, scale) {
        S.health = clamp(S.health + 2 * scale);
        S.approval = clamp(S.approval + 3 * scale);
        S.stability = clamp(S.stability + 2 * scale);
      }
    },
    digital: {
      name: 'Цифровое государство', icon: '💻',
      description: 'Электронные услуги, цифровой документооборот и автоматизация управления.',
      cost: 1050, months: 9, effect: 'Технологии +4, занятость +1, инфляция −0,8.',
      apply(S, scale) {
        S.tech = clamp(S.tech + 4 * scale);
        S.employment = clamp(S.employment + 1 * scale);
        S.inflation = clamp(S.inflation - 0.8 * scale);
      }
    },
    defense: {
      name: 'Оборонная промышленность', icon: '🛡️',
      description: 'Ремонт производственных линий и развитие выпуска базового оснащения.',
      cost: 1500, months: 12, effect: 'Оснащение +8, боеприпасы +10, промышленность +2.',
      apply(S, scale) {
        S.equipment = clamp(S.equipment + 8 * scale);
        S.ammo = clamp(S.ammo + 10 * scale);
        S.industry = clamp(S.industry + 2 * scale);
        S.morale = clamp(S.morale + 2 * scale);
      }
    },
    research: {
      name: 'Фонд научных исследований', icon: '🔬',
      description: 'Гранты, прикладные исследования и сотрудничество университетов с предприятиями.',
      cost: 1400, months: 14, effect: 'Технологии +10, ВВП +0,6%, занятость +0,6.',
      apply(S, scale) {
        S.tech = clamp(S.tech + 10 * scale);
        S.gdp = positive(S.gdp) * (1 + 0.006 * scale);
        S.employment = clamp(S.employment + 0.6 * scale);
      }
    }
  });

  function finite(value, fallback) {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  }

  function positive(value) {
    return Math.max(100, finite(value, 100));
  }

  function clamp(value, min = 0, max = 100) {
    return Math.max(min, Math.min(max, finite(value, min)));
  }

  function safeRegions(S) {
    return Array.isArray(S && S.regions) ? S.regions.filter(region => region && typeof region === 'object') : [];
  }

  function monthIndex(S) {
    return Math.max(0, Math.floor(finite(S.year, 1))) * 12 + Math.max(0, Math.floor(finite(S.month, 0)));
  }

  function ensure(S) {
    if (!S || typeof S !== 'object') return null;
    if (!S.novaria || typeof S.novaria !== 'object') S.novaria = {};
    const current = monthIndex(S);
    if (!S.novaria.projects || typeof S.novaria.projects !== 'object' || Array.isArray(S.novaria.projects)) {
      S.novaria.projects = {
        version: 1, active: [], levels: {}, history: [], lastTick: current, nextId: 1
      };
    }
    const state = S.novaria.projects;
    if (!Array.isArray(state.active)) state.active = [];
    if (!state.levels || typeof state.levels !== 'object' || Array.isArray(state.levels)) state.levels = {};
    if (!Array.isArray(state.history)) state.history = [];
    state.lastTick = Math.min(current, Math.floor(finite(state.lastTick, current)));
    state.nextId = Math.max(1, Math.floor(finite(state.nextId, 1)));
    state.active = state.active
      .filter(item => item && PROJECTS[item.key] && Number.isFinite(Number(item.months)))
      .map(item => {
        const months = Math.max(1, Math.min(24, Math.floor(finite(item.months, PROJECTS[item.key].months))));
        return {
          id: Math.max(1, Math.floor(finite(item.id, 1))),
          key: item.key,
          level: Math.max(1, Math.min(3, Math.floor(finite(item.level, 1)))),
          cost: Math.max(0, finite(item.cost, 0)),
          months,
          progress: Math.max(0, Math.min(months, Math.floor(finite(item.progress, 0)))),
          startedAt: Math.max(0, Math.floor(finite(item.startedAt, current)))
        };
      })
      .slice(0, 2);
    state.history = state.history.slice(0, 30);
    return state;
  }

  function quote(S, key) {
    const definition = PROJECTS[key];
    const state = ensure(S);
    if (!definition || !state) return { ok: false, reason: 'Неизвестный проект' };
    const level = Math.max(0, Math.floor(finite(state.levels[key], 0)));
    const active = state.active.some(item => item.key === key);
    const cost = Math.round(definition.cost * (1 + level * 0.55));
    if (level >= 3) return { ok: false, reason: 'Достигнут предел развития проекта', cost, level };
    if (active) return { ok: false, reason: 'Этот проект уже выполняется', cost, level };
    if (state.active.length >= 2) return { ok: false, reason: 'Можно одновременно вести не более двух проектов', cost, level };
    if (finite(S.money, 0) < cost) return { ok: false, reason: 'Недостаточно средств', cost, level };
    return { ok: true, cost, level: level + 1, months: definition.months };
  }

  function startProject(S, key) {
    if (root.__NG_MP) return { ok: false, reason: 'Национальные проекты пока доступны только в одиночной кампании' };
    const offer = quote(S, key);
    if (!offer.ok) return offer;
    const state = ensure(S);
    const definition = PROJECTS[key];
    S.money = Math.max(0, finite(S.money, 0) - offer.cost);
    state.active.push({
      id: state.nextId++, key, level: offer.level, cost: offer.cost,
      months: offer.months, progress: 0, startedAt: monthIndex(S)
    });
    if (Array.isArray(S.log)) {
      S.log.unshift('Начат национальный проект «' + definition.name + '» · уровень ' + offer.level + '.');
      S.log = S.log.slice(0, 100);
    }
    return { ok: true, cost: offer.cost, months: offer.months, level: offer.level };
  }

  function completeProject(S, state, project) {
    const definition = PROJECTS[project.key];
    if (!definition) return;
    const scale = 1 + (project.level - 1) * 0.15;
    definition.apply(S, scale);
    state.levels[project.key] = Math.max(0, Math.floor(finite(state.levels[project.key], 0))) + 1;
    state.history.unshift({
      key: project.key, level: project.level, completedAt: monthIndex(S), name: definition.name
    });
    state.history = state.history.slice(0, 30);
    if (Array.isArray(S.log)) {
      S.log.unshift('Завершён национальный проект «' + definition.name + '». ' + definition.effect);
      S.log = S.log.slice(0, 100);
    }
  }

  function tick(S) {
    if (root.__NG_MP) return;
    const state = ensure(S);
    if (!state) return;
    const current = monthIndex(S);
    if (current <= state.lastTick) return;
    state.lastTick = current;
    for (let index = state.active.length - 1; index >= 0; index -= 1) {
      const project = state.active[index];
      project.progress = Math.min(project.months, Math.max(0, finite(project.progress, 0)) + 1);
      if (project.progress >= project.months) {
        completeProject(S, state, project);
        state.active.splice(index, 1);
      }
    }
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  function formatMoney(value) {
    return Math.round(finite(value, 0)).toLocaleString('ru-RU');
  }

  function renderPanel(S) {
    if (root.__NG_MP) return '<section class="panel wide campaign-projects"><h2>🏗 Национальные проекты</h2><p class="muted">Национальные проекты пока доступны только в одиночной кампании. В мультиплеере прогресс должен подтверждаться сервером.</p></section>';
    const state = ensure(S);
    if (!state) return '';
    const activeKeys = new Set(state.active.map(item => item.key));
    const activeHtml = state.active.length
      ? state.active.map(item => {
          const definition = PROJECTS[item.key];
          const progress = Math.round(item.progress / item.months * 100);
          return '<article class="campaign-project campaign-project-active">' +
            '<div class="campaign-project-heading"><span>' + definition.icon + ' ' + escapeHtml(definition.name) + '</span><b>Уровень ' + item.level + '</b></div>' +
            '<p>' + escapeHtml(definition.description) + '</p>' +
            '<div class="campaign-project-meter"><i style="width:' + progress + '%"></i></div>' +
            '<small>' + item.progress + ' из ' + item.months + ' месяцев · ' + progress + '% готовности</small>' +
          '</article>';
        }).join('')
      : '<p class="campaign-project-empty">Пока нет действующих проектов. Выберите программу ниже.</p>';

    const cards = Object.entries(PROJECTS).map(([key, definition]) => {
      const offer = quote(S, key);
      const level = Math.max(0, Math.floor(finite(state.levels[key], 0)));
      const disabled = !offer.ok;
      const status = activeKeys.has(key) ? 'Уже выполняется' : level >= 3 ? 'Максимальный уровень' : 'Уровень ' + level + '/3';
      const buttonText = activeKeys.has(key) ? 'Выполняется' : level >= 3 ? 'Завершено' : 'Запустить проект';
      return '<article class="campaign-project">' +
        '<div class="campaign-project-heading"><span>' + definition.icon + ' ' + escapeHtml(definition.name) + '</span><b>' + status + '</b></div>' +
        '<p>' + escapeHtml(definition.description) + '</p>' +
        '<small>' + escapeHtml(definition.effect) + '</small>' +
        '<div class="campaign-project-footer"><span>' + formatMoney(offer.cost || definition.cost) + ' млн · ' + definition.months + ' мес.</span>' +
        '<button type="button" onclick="CampaignProjects.start(\'' + key + '\')" ' + (disabled ? 'disabled' : '') + '>' + buttonText + '</button></div>' +
      '</article>';
    }).join('');

    return '<section class="panel wide campaign-projects">' +
      '<h2>🏗 Национальные проекты и развитие страны</h2>' +
      '<p class="muted">Запускайте долгосрочные программы. Одновременно можно вести два проекта; каждый требует времени, а результат влияет на экономику и состояние государства. У каждого направления три уровня развития.</p>' +
      '<div class="campaign-project-summary"><span><b>' + formatMoney(S.money) + ' млн</b> · доступная казна</span><span><b>' + state.active.length + '/2</b> · активных проектов</span><span><b>' + state.history.length + '</b> · завершённых этапов</span></div>' +
      '<h3>Текущие программы</h3><div class="campaign-project-grid">' + activeHtml + '</div>' +
      '<h3>Каталог национальных проектов</h3><div class="campaign-project-grid">' + cards + '</div>' +
      '<p class="campaign-project-note">Стоимость следующего уровня увеличивается на 55%. Прогресс и результаты сохраняются в игровом сохранении.</p>' +
    '</section>';
  }

  function start(key) {
    const game = root.NG;
    const S = game && game.S;
    if (!S) return { ok: false, reason: 'Игра ещё не готова' };
    if (root.__NG_MP) {
      const result = { ok: false, reason: 'Национальные проекты пока доступны только в одиночной кампании' };
      if (game.toast) game.toast(result.reason);
      return result;
    }
    const result = startProject(S, key);
    if (result.ok && game.save) game.save();
    if (game.toast) game.toast(result.ok ? 'Национальный проект запущен' : result.reason);
    if (game.render) game.render();
    return result;
  }

  const api = { PROJECTS, ensure, quote, startProject, tick, renderPanel, start };
  const systems = root.NovaSystems;
  if (systems && !systems.__campaignProjectsWrapped) {
    const originalTick = systems.tick;
    const originalPanel = systems.panel;
    systems.tick = function (S) {
      const result = originalTick.apply(this, arguments);
      try { tick(S); } catch (error) { console.error('Campaign project tick failed', error); }
      return result;
    };
    systems.panel = function (S) {
      return renderPanel(S) + originalPanel.apply(this, arguments);
    };
    systems.__campaignProjectsWrapped = true;
  }
  root.CampaignProjects = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
