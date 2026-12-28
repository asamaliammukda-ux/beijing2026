/**
 * Personal Trip Planner SPA - Core Application Logic
 * Vanilla JavaScript (ES6+) with Promise.all() Concurrent Data Loading,
 * LocalStorage Persistence & Light/Dark Theme Switcher.
 */

(function () {
  'use strict';

  // State Management
  const state = {
    itinerary: [],
    restaurants: [],
    parkPlan: [],
    templeRoute: [],
    shichahaiRoute: [],
    summerPalaceRoute: [],
    budget: [],
    checklist: {},
    hero: {},
    activeSection: 'home-section',
    restaurantView: 'grid', // 'grid' | 'list'
    activeItineraryFilter: 'HIGHLIGHT',
    activeRestaurantFilter: 'Highlights',
    activeBudgetFilter: 'ALL',
    searchQuery: '',
    targetDepartureDate: null
  };

  // Curated itinerary highlights shown first in the Itinerary filter bar (matched by Image path)
  // Itinerary card (matched by Image path) that gets the in-park schedule table from data/universal-plan.csv
  const PARK_PLAN_IMAGE = 'images/itinerary/universal-studios.jpg';
  // Itinerary card that gets the worship route from data/yonghegong-route.csv
  const TEMPLE_ROUTE_IMAGE = 'images/itinerary/lama-temple.jpg';

  const HIGHLIGHT_IMAGES = new Set([
    'images/itinerary/universal-studios.jpg',
    'images/itinerary/lama-temple.jpg',
    'images/itinerary/summer-palace.jpg',
    'images/itinerary/mutianyu-great-wall.jpg',
    'images/itinerary/forbidden-city.jpg',
    'images/itinerary/temple-of-heaven.jpg'
  ]);

  // DOM Elements Cache
  const elements = {
    hero: document.getElementById('hero'),
    heroSubtitle: document.getElementById('heroSubtitle'),
    heroTitle: document.getElementById('heroTitle'),
    badgeDates: document.getElementById('badgeDates'),
    badgeHotel: document.getElementById('badgeHotel'),
    cdDays: document.getElementById('cd-days'),
    cdHours: document.getElementById('cd-hours'),
    cdMinutes: document.getElementById('cd-minutes'),
    cdSeconds: document.getElementById('cd-seconds'),
    navTabs: document.querySelectorAll('.nav-tab-btn'),
    sections: document.querySelectorAll('.content-section'),
    searchInput: document.getElementById('searchInput'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    filterBar: document.getElementById('filterBar'),
    itineraryContainer: document.getElementById('itinerary-timeline-wrapper'),
    restaurantsGrid: document.getElementById('restaurants-grid-wrapper'),
    budgetContainer: document.getElementById('budget-container'),
    gridViewBtn: document.getElementById('gridViewBtn'),
    listViewBtn: document.getElementById('listViewBtn'),
    checklistContainer: document.getElementById('checklist-container'),
    checklistProgressBar: document.getElementById('checklistProgressBar'),
    checklistProgressText: document.getElementById('checklistProgressText'),
    highlightsBadgeCount: document.getElementById('highlights-badge-count'),
    homeIntroText: document.getElementById('homeIntroText'),
    homeStatsWrapper: document.getElementById('home-stats-wrapper'),
    homeHighlightsWrapper: document.getElementById('home-highlights-wrapper'),
    homeDiningWrapper: document.getElementById('home-dining-wrapper')
  };

  /* ==========================================================================
     1. INITIALIZATION & DATA FETCHING
     ========================================================================== */

  document.addEventListener('DOMContentLoaded', initApp);

  function initApp() {
    initTheme();
    startCountdown();
    setupEventListeners();
    fetchAppData();
    registerServiceWorker();
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(err => console.warn('Service worker registration failed:', err));
    }
  }

  /* ==========================================================================
     2. THEME SWITCHER & LOCALSTORAGE PERSISTENCE
     ========================================================================== */

  function initTheme() {
    const savedTheme = localStorage.getItem('user-theme');
    let theme = 'dark'; // Default fallback

    if (savedTheme === 'light' || savedTheme === 'dark') {
      theme = savedTheme;
    } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
      theme = 'light';
    }

    setTheme(theme);

    // Listen for system color scheme changes if user hasn't set an explicit preference
    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => {
        if (!localStorage.getItem('user-theme')) {
          setTheme(e.matches ? 'dark' : 'light');
        }
      });
    }
  }

  function setTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
  }

  function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
    localStorage.setItem('user-theme', newTheme);
  }

  /**
   * Helper function to fetch and parse CSV file asynchronously using PapaParse
   * @param {string} url - The relative or absolute path to the CSV file
   * @returns {Promise<Array<Object>>} Parsed CSV rows as JavaScript objects
   */
  async function fetchAndParseCSV(url) {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch CSV file from ${url}: ${response.statusText}`);
    }
    const csvText = await response.text();
    return new Promise((resolve, reject) => {
      Papa.parse(csvText, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          if (results.errors && results.errors.length > 0) {
            console.warn(`PapaParse warnings for ${url}:`, results.errors);
          }
          resolve(results.data);
        },
        error: (err) => reject(err)
      });
    });
  }

  /**
   * Sums a numeric budget column (e.g. 'Price (THB)') across a set of budget rows
   */
  function sumBudgetColumn(rows, column) {
    return rows.reduce((acc, row) => {
      const val = parseFloat(String(row[column] || '').replace(/[^0-9.-]+/g, '')) || 0;
      return acc + val;
    }, 0);
  }

  /**
   * Fetch itinerary.csv, restaurants.csv, budget.csv, and checklist.json concurrently using Promise.all()
   */
  async function fetchAppData() {
    try {
      showLoadingState();

      const [itineraryData, restaurantsData, budgetData, checklistRes, heroRes, parkPlanData, templeRouteData, shichahaiRouteData, summerPalaceRouteData] = await Promise.all([
        fetchAndParseCSV('data/itinerary.csv'),
        fetchAndParseCSV('data/restaurants.csv'),
        fetchAndParseCSV('data/budget.csv'),
        fetch('data/checklist.json'),
        fetch('data/hero.json'),
        fetchAndParseCSV('data/universal-plan.csv').catch(() => []),
        fetchAndParseCSV('data/yonghegong-route.csv').catch(() => []),
        fetchAndParseCSV('data/shichahai-route.csv').catch(() => []),
        fetchAndParseCSV('data/summer-palace-route.csv').catch(() => [])
      ]);

      if (!checklistRes.ok) {
        throw new Error('Failed to load checklist.json file.');
      }
      if (!heroRes.ok) {
        throw new Error('Failed to load hero.json file.');
      }

      state.itinerary = itineraryData;
      state.restaurants = restaurantsData;
      state.parkPlan = parkPlanData;
      state.templeRoute = templeRouteData;
      state.shichahaiRoute = shichahaiRouteData;
      state.summerPalaceRoute = summerPalaceRouteData;
      state.budget = budgetData;
      state.checklist = await checklistRes.json();
      state.hero = await heroRes.json();

      renderHero();

      // Update Highlights Count Badge
      if (elements.highlightsBadgeCount && state.itinerary.length) {
        elements.highlightsBadgeCount.textContent = `${state.itinerary.length} Activities • ${state.restaurants.length} Dining Spots`;
      }

      // Render App Components
      renderFilterBar();
      renderItinerary();
      renderRestaurants();
      renderBudget();
      renderChecklist();
      renderHome();
      updateChecklistProgress();

      // Home is the default landing tab — it has no day/type filters
      elements.filterBar.style.display = 'none';

    } catch (error) {
      console.error('Error fetching trip data:', error);
      showErrorState(error.message);
    }
  }

  /**
   * Render hero header text (subtitle, title, travel dates & hotel badges) from hero.json
   */
  function renderHero() {
    const hero = state.hero;
    if (!hero) return;

    if (elements.heroSubtitle) elements.heroSubtitle.textContent = hero.subtitle || '';
    if (elements.heroTitle) {
      elements.heroTitle.innerHTML = `${escapeHTML(hero.titleMain || '')} <span>${escapeHTML(hero.titleAccent || '')}</span>`;
    }
    if (elements.badgeDates) elements.badgeDates.textContent = hero.travelDates || '';
    if (elements.badgeHotel) elements.badgeHotel.textContent = hero.hotel || '';
  }

  /**
   * Render the Home overview tab: trip description, quick stats, and highlight
   * cards pulled from the itinerary and restaurants data already in state.
   */
  function renderHome() {
    if (elements.homeIntroText) {
      elements.homeIntroText.textContent = (state.hero && state.hero.description) || '';
    }

    const dayCount = new Set(state.itinerary.map(item => item.Date)).size;
    const totalTHB = sumBudgetColumn(state.budget, 'Price (THB)');

    if (elements.homeStatsWrapper) {
      elements.homeStatsWrapper.innerHTML = `
        <div class="budget-summary-card card-thb">
          <div class="summary-top"><span class="summary-label">Trip Days</span></div>
          <div class="summary-amount">${dayCount}</div>
        </div>
        <div class="budget-summary-card card-cny">
          <div class="summary-top"><span class="summary-label">Activities</span></div>
          <div class="summary-amount">${state.itinerary.length}</div>
        </div>
        <div class="budget-summary-card card-thb">
          <div class="summary-top"><span class="summary-label">Dining Spots</span></div>
          <div class="summary-amount">${state.restaurants.length}</div>
        </div>
        <div class="budget-summary-card card-cny">
          <div class="summary-top"><span class="summary-label">Est. Budget</span></div>
          <div class="summary-amount">฿${totalTHB.toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</div>
        </div>
      `;
    }

    if (elements.homeHighlightsWrapper) {
      const highlightStops = state.itinerary.filter(item => HIGHLIGHT_IMAGES.has(item.Image));
      elements.homeHighlightsWrapper.innerHTML = highlightStops.map(item => `
        <div class="restaurant-card has-image home-nav-card" data-nav="itinerary-section">
          <div class="restaurant-img-wrapper">
            <img src="${escapeHTML(item.Image.trim())}" alt="${escapeHTML(item.Topic)}" class="restaurant-img" loading="lazy">
            <span class="type-badge">${escapeHTML(item.Date.trim())}</span>
          </div>
          <div class="restaurant-info">
            <div class="restaurant-content-top">
              <h3 class="restaurant-name">${escapeHTML(item.Topic)}</h3>
            </div>
          </div>
        </div>
      `).join('');
    }

    if (elements.homeDiningWrapper) {
      const highlightDining = state.restaurants.filter(item => (item.Type || '').toLowerCase().includes('highlight'));
      elements.homeDiningWrapper.innerHTML = highlightDining.map(item => `
        <div class="restaurant-card has-image home-nav-card" data-nav="restaurants-section">
          <div class="restaurant-img-wrapper">
            <img src="${escapeHTML(item.Image.trim())}" alt="${escapeHTML(item.List)}" class="restaurant-img" loading="lazy">
            ${item.Price ? `<span class="price-badge">${escapeHTML(item.Price)}</span>` : ''}
          </div>
          <div class="restaurant-info">
            <div class="restaurant-content-top">
              <h3 class="restaurant-name">${escapeHTML(item.List)}</h3>
            </div>
          </div>
        </div>
      `).join('');
    }

    // Clicking a Home highlight card jumps straight to its tab, filtered to Highlights
    document.querySelectorAll('#home-highlights-wrapper .home-nav-card, #home-dining-wrapper .home-nav-card').forEach(card => {
      card.addEventListener('click', () => {
        const targetId = card.getAttribute('data-nav');
        if (targetId === 'itinerary-section') state.activeItineraryFilter = 'HIGHLIGHT';
        if (targetId === 'restaurants-section') state.activeRestaurantFilter = 'Highlights';
        switchSection(targetId);
      });
    });
  }

  /* ==========================================================================
     3. COUNTDOWN TIMER LOGIC
     ========================================================================== */

  function startCountdown() {
    const departureAttr = elements.hero ? elements.hero.getAttribute('data-departure') : null;
    state.targetDepartureDate = new Date(departureAttr || '2026-12-29T10:10:00+07:00');

    function updateTimer() {
      const now = new Date().getTime();
      const distance = state.targetDepartureDate.getTime() - now;

      if (distance < 0) {
        elements.cdDays.textContent = '00';
        elements.cdHours.textContent = '00';
        elements.cdMinutes.textContent = '00';
        elements.cdSeconds.textContent = '00';
        return;
      }

      const days = Math.floor(distance / (1000 * 60 * 60 * 24));
      const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((distance % (1000 * 60)) / 1000);

      elements.cdDays.textContent = padZero(days);
      elements.cdHours.textContent = padZero(hours);
      elements.cdMinutes.textContent = padZero(minutes);
      elements.cdSeconds.textContent = padZero(seconds);
    }

    updateTimer();
    setInterval(updateTimer, 1000);
  }

  function padZero(num) {
    return num < 10 ? `0${num}` : num;
  }

  /* ==========================================================================
     4. EVENT HANDLERS & NAVIGATION TABS
     ========================================================================== */

  function setupEventListeners() {
    // Theme Toggle Button
    if (elements.themeToggleBtn) {
      elements.themeToggleBtn.addEventListener('click', toggleTheme);
    }

    // Navigation Tabs
    elements.navTabs.forEach(tab => {
      tab.addEventListener('click', () => {
        const targetId = tab.getAttribute('data-target');
        switchSection(targetId);
      });
    });

    // View Switcher for Restaurants
    elements.gridViewBtn.addEventListener('click', () => {
      state.restaurantView = 'grid';
      elements.gridViewBtn.classList.add('active');
      elements.listViewBtn.classList.remove('active');
      elements.restaurantsGrid.classList.remove('list-view');
    });

    elements.listViewBtn.addEventListener('click', () => {
      state.restaurantView = 'list';
      elements.listViewBtn.classList.add('active');
      elements.gridViewBtn.classList.remove('active');
      elements.restaurantsGrid.classList.add('list-view');
    });

    // Real-time Search Input (debounced to avoid re-rendering on every keystroke)
    elements.searchInput.addEventListener('input', debounce((e) => {
      state.searchQuery = e.target.value.toLowerCase().trim();
      renderItinerary();
      renderRestaurants();
      renderBudget();
    }, 200));
  }

  /**
   * Returns a debounced version of fn that only runs after `delay` ms of inactivity
   */
  function debounce(fn, delay) {
    let timeoutId;
    return function (...args) {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  function switchSection(targetId) {
    state.activeSection = targetId;

    elements.navTabs.forEach(tab => {
      const isActive = tab.getAttribute('data-target') === targetId;
      tab.classList.toggle('active', isActive);
      tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });

    elements.sections.forEach(sec => {
      if (sec.id === targetId) {
        sec.style.display = 'block';
      } else {
        sec.style.display = 'none';
      }
    });

    // Toggle filter bar visibility based on section
    if (targetId === 'home-section' || targetId === 'checklist-section') {
      elements.filterBar.style.display = 'none';
    } else {
      elements.filterBar.style.display = 'flex';
      renderFilterBar();
    }
  }

  /* ==========================================================================
     5. FILTER BAR RENDERER
     ========================================================================== */

  function renderFilterBar() {
    elements.filterBar.innerHTML = '';

    if (state.activeSection === 'itinerary-section') {
      // Highlight category first, then unique Days, All Days last
      const days = [...new Set(state.itinerary.map(item => item.Date))];
      const options = ['HIGHLIGHT', ...days, 'ALL'];
      options.forEach(day => {
        const chip = document.createElement('button');
        chip.className = `filter-chip ${state.activeItineraryFilter === day ? 'active' : ''}`;
        chip.textContent = day === 'HIGHLIGHT' ? 'Highlights' : day === 'ALL' ? 'All Days' : day.split('-')[0].trim();
        chip.addEventListener('click', () => {
          state.activeItineraryFilter = day;
          renderFilterBar();
          renderItinerary();
        });
        elements.filterBar.appendChild(chip);
      });
    } else if (state.activeSection === 'restaurants-section') {
      // Get unique types (Highlights already appears first in the data), All Dining last
      const types = [...new Set(state.restaurants.map(item => item.Type.split('•')[0].trim())), 'ALL'];
      types.forEach(type => {
        const chip = document.createElement('button');
        chip.className = `filter-chip ${state.activeRestaurantFilter === type ? 'active' : ''}`;
        chip.textContent = type === 'ALL' ? 'All Dining' : type;
        chip.addEventListener('click', () => {
          state.activeRestaurantFilter = type;
          renderFilterBar();
          renderRestaurants();
        });
        elements.filterBar.appendChild(chip);
      });
    } else if (state.activeSection === 'budget-section') {
      // Get unique budget types
      const types = ['ALL', ...new Set(state.budget.map(item => item.Type).filter(Boolean))];
      types.forEach(type => {
        const chip = document.createElement('button');
        chip.className = `filter-chip ${state.activeBudgetFilter === type ? 'active' : ''}`;
        chip.textContent = type === 'ALL' ? 'All Expenses' : type;
        chip.addEventListener('click', () => {
          state.activeBudgetFilter = type;
          renderFilterBar();
          renderBudget();
        });
        elements.filterBar.appendChild(chip);
      });
    }
  }

  /* ==========================================================================
     6. ITINERARY RENDERER (VERTICAL TIMELINE)
     ========================================================================== */

  function renderItinerary() {
    let filtered = state.itinerary;

    // Filter by Day (or curated Highlights)
    if (state.activeItineraryFilter === 'HIGHLIGHT') {
      filtered = filtered.filter(item => HIGHLIGHT_IMAGES.has(item.Image));
    } else if (state.activeItineraryFilter !== 'ALL') {
      filtered = filtered.filter(item => item.Date === state.activeItineraryFilter);
    }

    // Filter by Search Query
    if (state.searchQuery) {
      filtered = filtered.filter(item => 
        (item.Topic && item.Topic.toLowerCase().includes(state.searchQuery)) ||
        (item.Detail && item.Detail.toLowerCase().includes(state.searchQuery)) ||
        (item.Date && item.Date.toLowerCase().includes(state.searchQuery)) ||
        (item.Time && item.Time.toLowerCase().includes(state.searchQuery))
      );
    }

    if (filtered.length === 0) {
      elements.itineraryContainer.innerHTML = `
        <div style="text-align: center; padding: 3rem; color: var(--text-muted);">
          <p>No itinerary activities match your search criteria.</p>
        </div>
      `;
      return;
    }

    // Group items by Date
    const grouped = {};
    filtered.forEach(item => {
      if (!grouped[item.Date]) grouped[item.Date] = [];
      grouped[item.Date].push(item);
    });

    // Match itinerary stops to restaurants.csv by Amap link or image path
    const restaurantByLink = new Map();
    state.restaurants.forEach(r => {
      [r.Amap, r.Image].forEach(key => { if (key && key.trim()) restaurantByLink.set(key.trim(), r); });
    });

    let html = '';

    for (const [date, items] of Object.entries(grouped)) {
      html += `
        <div class="timeline-day-group">
          <div class="timeline-day-header">
            <span class="timeline-day-dot"></span>
            <span class="timeline-day-title">${escapeHTML(date)}</span>
          </div>
          <div class="timeline-items-wrapper">
      `;

      items.forEach(item => {
        const restaurant = restaurantByLink.get((item.Amap || '').trim()) || restaurantByLink.get((item.Image || '').trim());
        const hasImage = Boolean(item.Image && typeof item.Image === 'string' && item.Image.trim() !== '');
        const hasAmap = Boolean(item.Amap && typeof item.Amap === 'string' && item.Amap.trim() !== '');
        const hasTimeSpent = Boolean(item.Time_spent && typeof item.Time_spent === 'string' && item.Time_spent.trim() !== '' && item.Time_spent.trim() !== '-');

        const topicText = (item.Topic && typeof item.Topic === 'string' && item.Topic.trim() !== '')
          ? item.Topic.trim()
          : (item.Detail && typeof item.Detail === 'string' ? item.Detail.trim() : '');

        const detailText = (item.Topic && item.Detail && typeof item.Detail === 'string' && item.Detail.trim() !== '' && item.Detail.trim() !== item.Topic.trim())
          ? item.Detail.trim()
          : '';

        // Restaurant stops: pull "เมนูแนะนำ:" out of the detail into its own box, else use the restaurant's Menu
        const [detailBody, showsPart] = detailText.split('การแสดงที่น่าสนใจ:');
        const [descText, inlineMenu] = detailBody.split('เมนูแนะนำ:');
        const menuText = (inlineMenu || (restaurant && restaurant.Menu) || '').trim();
        // "การแสดงที่น่าสนใจ:" items are separated by ";" (Name - description)
        const shows = (showsPart || '').split(';').map(x => x.trim()).filter(Boolean);
        const hasDetail = Boolean(descText.trim() !== '');

        const imageHTML = hasImage ? `
          <div class="timeline-thumb-wrapper">
            <img src="${escapeHTML(item.Image.trim())}" alt="${escapeHTML(topicText || 'Itinerary activity')}" class="timeline-thumb" loading="lazy" onerror="this.onerror=null; if(this.closest('.timeline-card')) { this.closest('.timeline-card').classList.remove('has-image'); this.closest('.timeline-card').classList.add('no-image'); } if(this.parentNode) this.parentNode.remove();">
          </div>
        ` : '';

        // Extras inside the card text column: in-park plan, then show list at the bottom
        const showsHTML = shows.length ? `
          <div class="timeline-menu-box">
            <span class="timeline-menu-label">การแสดงที่น่าสนใจ</span>
            <ul class="timeline-show-list">
              ${shows.map(x => {
                const [name, ...desc] = x.split(' - ');
                return `<li><strong>${escapeHTML(name)}</strong>${desc.length ? ` — ${escapeHTML(desc.join(' - '))}` : ''}</li>`;
              }).join('')}
            </ul>
          </div>
        ` : '';
        const parkPlanHTML = item.Image === PARK_PLAN_IMAGE && state.parkPlan.length ? renderParkPlan(state.parkPlan) : '';
        const templeRouteHTML = item.Image === TEMPLE_ROUTE_IMAGE && state.templeRoute.length ? renderTempleRoute(state.templeRoute, 'เส้นทางไหว้พระวัดยงเหอกง')
          : (topicText.includes('Shichahai') && !topicText.startsWith('เดินทาง') && state.shichahaiRoute.length ? renderTempleRoute(state.shichahaiRoute, 'จุดเที่ยวย่านสือช่าไห่')
          : (item.Image === 'images/itinerary/summer-palace.jpg' && state.summerPalaceRoute.length ? renderTempleRoute(state.summerPalaceRoute, 'แพลนเที่ยวพระราชวังฤดูร้อน') : ''));

        const amapHTML = hasAmap ? `
          <a href="${escapeHTML(item.Amap.trim())}" target="_blank" rel="noopener noreferrer" class="amap-pill-btn" title="Open in Amap (高德地图)">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            Amap
          </a>
        ` : '';

        html += `
          <div class="timeline-card ${hasImage ? 'has-image' : 'no-image'}">
            ${imageHTML}
            <div class="timeline-card-content">
              <div class="timeline-card-meta">
                <span class="time-pill">${escapeHTML(item.Time)}</span>
                ${hasTimeSpent ? `
                <span class="duration-pill">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  ${escapeHTML(item.Time_spent)}
                </span>
                ` : ''}
                ${amapHTML}
              </div>
              <h3 class="timeline-topic-title">${escapeHTML(topicText)}</h3>
              ${hasDetail ? `<p class="timeline-detail-desc">${escapeHTML(descText.trim())}</p>` : ''}
              ${menuText ? `
              <div class="timeline-menu-box">
                <span class="timeline-menu-label">เมนูแนะนำ</span>
                <p class="timeline-menu-text">${escapeHTML(menuText)}</p>
              </div>
              ` : ''}
              ${parkPlanHTML}
              ${templeRouteHTML}
              ${showsHTML}
            </div>
          </div>
        `;
      });

      html += `
          </div>
        </div>
      `;
    }

    elements.itineraryContainer.innerHTML = html;
  }

  // In-park hour-by-hour schedule shown inside the Universal Studios card
  function renderParkPlan(rows) {
    const body = rows.map(r => `
      <tr>
        <td class="park-plan-time">${escapeHTML(r.Time || '')}</td>
        <td>
          <span class="park-plan-zone">${escapeHTML(r.Zone || '')}</span>
          <span class="park-plan-activity">${escapeHTML(r.Activity || '')}</span>
        </td>
        <td class="park-plan-note">${escapeHTML(r.Note || '')}</td>
      </tr>
    `).join('');
    return `
      <div class="park-plan">
        <span class="timeline-menu-label">แพลนเที่ยวในสวน</span>
        <table class="park-plan-table">
          <thead><tr><th scope="col">เวลา</th><th scope="col">โซน / เครื่องเล่น</th><th scope="col">Note</th></tr></thead>
          <tbody>${body}</tbody>
        </table>
      </div>
    `;
  }

  // Lama Temple worship route: one numbered stop per row, remaining columns as labelled lines
  function renderTempleRoute(rows, title) {
    const keys = Object.keys(rows[0]);
    const [numKey, nameKey, cnKey, ...infoKeys] = keys;
    const stops = rows.map(r => {
      const cn = (r[cnKey] || '').trim();
      const info = infoKeys
        .filter(k => k !== 'Image' && r[k] && r[k].trim() && r[k].trim() !== '—')
        .map(k => k === 'Amap'
          ? `<a href="${escapeHTML(r[k].trim())}" target="_blank" rel="noopener noreferrer" class="amap-pill-btn route-amap">Amap</a>`
          : `<p class="route-info"><span class="route-info-label">${escapeHTML(k)}:</span> ${escapeHTML(r[k].trim())}</p>`)
        .join('');
      return `
        <li class="route-stop">
          <span class="route-num">${escapeHTML(r[numKey] || '')}</span>
          ${r.Image ? `<img class="route-thumb" src="${escapeHTML(r.Image)}" alt="${escapeHTML(r[nameKey] || '')}" loading="lazy">` : ''}
          <div>
            <p class="route-name">${escapeHTML(r[nameKey] || '')}${cn && cn !== '—' ? ` <span class="route-cn">${escapeHTML(cn)}</span>` : ''}</p>
            ${info}
          </div>
        </li>
      `;
    }).join('');
    return `
      <div class="park-plan">
        <span class="timeline-menu-label">${escapeHTML(title)}</span>
        <ol class="route-list">${stops}</ol>
        ${rows.some(r => r.Image) ? '<p class="route-credit">รูป: Wikimedia Commons (CC BY / CC BY-SA / CC0)</p>' : ''}
      </div>
    `;
  }

  /* ==========================================================================
     7. RESTAURANTS RENDERER (CARDS GRID/LIST)
     ========================================================================== */

  function renderRestaurants() {
    let filtered = state.restaurants;

    // Filter by Type
    if (state.activeRestaurantFilter !== 'ALL') {
      filtered = filtered.filter(item => (item.Type || '').toLowerCase().includes(state.activeRestaurantFilter.toLowerCase()));
    }

    // Filter by Search Query
    if (state.searchQuery) {
      filtered = filtered.filter(item => 
        (item.List && item.List.toLowerCase().includes(state.searchQuery)) ||
        (item.Story && item.Story.toLowerCase().includes(state.searchQuery)) ||
        (item.Food && item.Food.toLowerCase().includes(state.searchQuery)) ||
        (item.Menu && item.Menu.toLowerCase().includes(state.searchQuery)) ||
        (item.Recommended_Day && item.Recommended_Day.toLowerCase().includes(state.searchQuery)) ||
        (item.Address && item.Address.toLowerCase().includes(state.searchQuery))
      );
    }

    if (filtered.length === 0) {
      elements.restaurantsGrid.innerHTML = `
        <div style="text-align: center; grid-column: 1/-1; padding: 3rem; color: var(--text-muted);">
          <p>No dining spots match your search criteria.</p>
        </div>
      `;
      return;
    }

    let html = '';

    filtered.forEach(item => {
      const hasImage = Boolean(item.Image && typeof item.Image === 'string' && item.Image.trim() !== '');
      const hasAmap = Boolean(item.Amap && typeof item.Amap === 'string' && item.Amap.trim() !== '');
      const hasPrice = Boolean(item.Price && typeof item.Price === 'string' && item.Price.trim() !== '');
      const hasType = Boolean(item.Type && typeof item.Type === 'string' && item.Type.trim() !== '');

      const storyText = (item.Story && typeof item.Story === 'string' && item.Story.trim() !== '') 
        ? item.Story.trim() 
        : (item.Food && typeof item.Food === 'string' ? item.Food.trim() : '');

      const menuText = (item.Menu && typeof item.Menu === 'string') ? item.Menu.trim() : '';
      const recommendedDayText = (item.Recommended_Day && typeof item.Recommended_Day === 'string') ? item.Recommended_Day.trim() : '';

      const imageHTML = hasImage ? `
        <div class="restaurant-img-wrapper">
          <img src="${escapeHTML(item.Image.trim())}" alt="${escapeHTML(item.List || 'Restaurant spot')}" class="restaurant-img" loading="lazy" onerror="this.onerror=null; if(this.closest('.restaurant-card')) { this.closest('.restaurant-card').classList.remove('has-image'); this.closest('.restaurant-card').classList.add('no-image'); } if(this.parentNode) this.parentNode.remove();">
          ${hasPrice ? `<span class="price-badge">${escapeHTML(item.Price)}</span>` : ''}
          ${hasType ? `<span class="type-badge" data-type="${escapeHTML(item.Type)}">${escapeHTML(item.Type)}</span>` : ''}
        </div>
      ` : '';

      const inlineBadgesHTML = (!hasImage && (hasPrice || hasType)) ? `
        <div class="restaurant-badges-inline">
          ${hasPrice ? `<span class="price-badge-inline">${escapeHTML(item.Price)}</span>` : ''}
          ${hasType ? `<span class="type-badge-inline" data-type="${escapeHTML(item.Type)}">${escapeHTML(item.Type)}</span>` : ''}
        </div>
      ` : '';

      const amapHTML = hasAmap ? `
        <a href="${escapeHTML(item.Amap.trim())}" target="_blank" rel="noopener noreferrer" class="amap-btn">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          Location (Amap)
        </a>
      ` : '';

      const hasLink = Boolean(item.Link && typeof item.Link === 'string' && item.Link.trim() !== '');
      const linkHTML = hasLink ? `
        <a href="${escapeHTML(item.Link.trim())}" target="_blank" rel="noopener noreferrer" class="amap-btn">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
          </svg>
          More Info
        </a>
      ` : '';

      html += `
        <div class="restaurant-card ${hasImage ? 'has-image' : 'no-image'}">
          ${imageHTML}
          <div class="restaurant-info">
            <div class="restaurant-content-top">
              ${inlineBadgesHTML}
              <h3 class="restaurant-name">${escapeHTML(item.List)}</h3>
              
              ${recommendedDayText !== '' ? `
              <div class="restaurant-day-chip">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                <span><strong>วันที่แนะนำ:</strong> ${escapeHTML(recommendedDayText)}</span>
              </div>
              ` : ''}

              ${menuText !== '' ? `
              <div class="restaurant-menu-block">
                <span class="restaurant-block-label">⭐ เมนูแนะนำห้ามพลาด:</span>
                <p class="restaurant-menu-text">${escapeHTML(menuText)}</p>
              </div>
              ` : ''}

              ${storyText !== '' ? `
              <div class="restaurant-story-block">
                <details class="restaurant-story-details">
                  <summary class="restaurant-story-summary">
                    <span>🏛️ จุดเด่น & ความนิยม</span>
                    <svg class="details-chevron" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                    </svg>
                  </summary>
                  <p class="restaurant-story-text">${escapeHTML(storyText)}</p>
                </details>
              </div>
              ` : ''}
            </div>

            <div class="restaurant-footer-row">
              ${(item.Address && item.Address.trim() !== '') ? `
              <p class="restaurant-address">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                ${escapeHTML(item.Address)}
              </p>
              ` : ''}
              ${amapHTML}
              ${linkHTML}
            </div>
          </div>
        </div>
      `;
    });

    elements.restaurantsGrid.innerHTML = html;
  }

  /* ==========================================================================
     8. BUDGET RENDERER (SUMMARY METRICS, BANNER & RESPONSIVE TABLE)
     ========================================================================== */

  function renderBudget() {
    if (!elements.budgetContainer) return;

    let filtered = state.budget;

    // Filter by Type
    if (state.activeBudgetFilter !== 'ALL') {
      filtered = filtered.filter(item => (item.Type || '').toLowerCase() === state.activeBudgetFilter.toLowerCase());
    }

    // Filter by Search Query
    if (state.searchQuery) {
      filtered = filtered.filter(item => 
        (item.Item && item.Item.toLowerCase().includes(state.searchQuery)) ||
        (item.Type && item.Type.toLowerCase().includes(state.searchQuery)) ||
        (item.Note && item.Note.toLowerCase().includes(state.searchQuery))
      );
    }

    // Calculations
    const totalTHB = sumBudgetColumn(filtered, 'Price (THB)');
    const totalCNY = sumBudgetColumn(filtered, 'Price (CNY)');

    let html = `
      <!-- Exchange Rate Reference Banner -->
      <div class="exchange-rate-banner">
        <div class="rate-left">
          <div class="rate-icon-badge">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
            </svg>
          </div>
          <div>
            <h4 class="rate-title">Exchange Rate Reference</h4>
            <p class="rate-subtitle">Benchmark Currency Ratio: <strong>1 CNY ≈ 5.08 THB</strong> &nbsp;|&nbsp; <strong>1 THB ≈ 0.197 CNY</strong></p>
          </div>
        </div>
        <div class="rate-pills-wrap">
          <span class="rate-pill-flag">🇨🇳 1 CNY = ฿5.08 THB</span>
          <span class="rate-pill-flag">🇹🇭 100 THB = ¥19.69 CNY</span>
        </div>
      </div>

      <!-- Budget Summary Cards -->
      <div class="budget-summary-grid">
        <div class="budget-summary-card card-thb">
          <div class="summary-top">
            <span class="summary-label">Total Estimated (THB)</span>
            <span class="currency-badge thb">THB (฿)</span>
          </div>
          <div class="summary-amount">฿${totalTHB.toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</div>
          <div class="summary-note">Thai Baht total estimated expenditure</div>
        </div>

        <div class="budget-summary-card card-cny">
          <div class="summary-top">
            <span class="summary-label">Total Estimated (CNY)</span>
            <span class="currency-badge cny">CNY (¥)</span>
          </div>
          <div class="summary-amount">¥${totalCNY.toLocaleString('zh-CN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</div>
          <div class="summary-note">Chinese Yuan (RMB) equivalent</div>
        </div>

        <div class="budget-summary-card card-count">
          <div class="summary-top">
            <span class="summary-label">Filtered Items</span>
            <span class="currency-badge count">LEDGER</span>
          </div>
          <div class="summary-amount">${filtered.length} <span class="summary-subtext">Expenses</span></div>
          <div class="summary-note">Active budget category records</div>
        </div>
      </div>
    `;

    if (filtered.length === 0) {
      html += `
        <div style="text-align: center; padding: 3rem; color: var(--text-muted); background: var(--bg-card); border: 1px solid var(--border-glass); border-radius: var(--radius-lg); margin-top: 1rem;">
          <p>No budget items match your search or filter criteria.</p>
        </div>
      `;
      elements.budgetContainer.innerHTML = html;
      return;
    }

    html += `
      <!-- Desktop & Tablet Budget Table Container -->
      <div class="budget-table-container">
        <table class="budget-table">
          <thead>
            <tr>
              <th style="width: 28%;">Item & Description</th>
              <th style="width: 16%;">Type</th>
              <th style="width: 16%; text-align: right;">Price (THB)</th>
              <th style="width: 16%; text-align: right;">Price (CNY)</th>
              <th style="width: 24%;">Note / Booking Info</th>
            </tr>
          </thead>
          <tbody>
    `;

    filtered.forEach(item => {
      const priceTHB = parseFloat(String(item['Price (THB)'] || '').replace(/[^0-9.-]+/g, '')) || 0;
      const priceCNY = parseFloat(String(item['Price (CNY)'] || '').replace(/[^0-9.-]+/g, '')) || 0;
      const badgeClass = getBudgetTypeBadgeClass(item.Type);

      html += `
        <tr>
          <td class="budget-item-col">
            <span class="budget-item-name">${escapeHTML(item.Item)}</span>
          </td>
          <td>
            <span class="budget-type-badge ${badgeClass}">${escapeHTML(item.Type)}</span>
          </td>
          <td class="budget-price-thb">
            ฿${priceTHB.toLocaleString('th-TH')}
          </td>
          <td class="budget-price-cny">
            ¥${priceCNY.toLocaleString('zh-CN')}
          </td>
          <td class="budget-note-col">
            ${escapeHTML(item.Note || '-')}
          </td>
        </tr>
      `;
    });

    html += `
          </tbody>
        </table>
      </div>

      <!-- Mobile Budget Cards View (Visible on Small Screens) -->
      <div class="budget-mobile-cards">
    `;

    filtered.forEach(item => {
      const priceTHB = parseFloat(String(item['Price (THB)'] || '').replace(/[^0-9.-]+/g, '')) || 0;
      const priceCNY = parseFloat(String(item['Price (CNY)'] || '').replace(/[^0-9.-]+/g, '')) || 0;
      const badgeClass = getBudgetTypeBadgeClass(item.Type);

      html += `
        <div class="budget-mobile-card">
          <div class="mobile-card-top">
            <span class="budget-item-name">${escapeHTML(item.Item)}</span>
            <span class="budget-type-badge ${badgeClass}">${escapeHTML(item.Type)}</span>
          </div>
          <div class="mobile-card-prices">
            <div class="price-chip-thb">
              <span class="price-label">THB</span>
              <span class="price-val">฿${priceTHB.toLocaleString('th-TH')}</span>
            </div>
            <div class="price-chip-cny">
              <span class="price-label">CNY</span>
              <span class="price-val">¥${priceCNY.toLocaleString('zh-CN')}</span>
            </div>
          </div>
          ${item.Note ? `<p class="mobile-card-note">${escapeHTML(item.Note)}</p>` : ''}
        </div>
      `;
    });

    html += `
      </div>
    `;

    elements.budgetContainer.innerHTML = html;
  }

  function getBudgetTypeBadgeClass(type) {
    const t = (type || '').toLowerCase();
    if (t.includes('flight')) return 'type-flights';
    if (t.includes('hotel') || t.includes('accom')) return 'type-hotel';
    if (t.includes('attract')) return 'type-attraction';
    if (t.includes('food') || t.includes('din')) return 'type-dining';
    if (t.includes('trans')) return 'type-transport';
    if (t.includes('shop')) return 'type-shopping';
    return 'type-misc';
  }

  /* ==========================================================================
     9. CHECKLIST RENDERER & LOCALSTORAGE PERSISTENCE
     ========================================================================== */

  function renderChecklist() {
    if (!state.checklist.checklist_sections) return;

    let html = '';

    state.checklist.checklist_sections.forEach(category => {
      html += `
        <div class="checklist-category-card">
          <div class="category-header">
            <div class="category-icon-box">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h3 class="category-title">${escapeHTML(category.category_name)}</h3>
          </div>
      `;

      category.groups.forEach(group => {
        html += `
          <div class="checklist-group">
            <div class="group-name">${escapeHTML(group.group_name)}</div>
            <div class="checklist-items-list">
        `;

        group.items.forEach(item => {
          const isChecked = getStoredCheckState(item.id);

          html += `
            <div class="checklist-item ${isChecked ? 'checked' : ''}" data-id="${escapeHTML(item.id)}">
              <div class="custom-checkbox-wrapper">
                <input type="checkbox" id="${escapeHTML(item.id)}" class="hidden-checkbox" ${isChecked ? 'checked' : ''}>
                <div class="custom-checkbox-box">
                  <svg class="checkbox-check-icon" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
                  </svg>
                </div>
              </div>
              <div class="checklist-item-body">
                <div class="task-title-row">
                  <span class="task-title">${escapeHTML(item.task)}</span>
                  <span class="badge-tag ${escapeHTML(item.badge_type || 'info')}">${escapeHTML(item.badge_text)}</span>
                </div>
                <div class="task-notes-row">
                  ${(item.time_note && item.time_note.trim() !== '') ? `
                  <div class="note-item">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    ${escapeHTML(item.time_note)}
                  </div>
                  ` : ''}
                  ${(item.channel_note && item.channel_note.trim() !== '') ? `
                  <div class="note-item">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z" />
                    </svg>
                    ${escapeHTML(item.channel_note)}
                  </div>
                  ` : ''}
                </div>
              </div>
            </div>
          `;
        });

        html += `
            </div>
          </div>
        `;
      });

      html += `
        </div>
      `;
    });

    elements.checklistContainer.innerHTML = html;

    // Attach Click Event Handlers to Checklist Items
    document.querySelectorAll('.checklist-item').forEach(card => {
      card.addEventListener('click', (e) => {
        const id = card.getAttribute('data-id');
        const checkbox = card.querySelector('.hidden-checkbox');

        if (e.target !== checkbox) {
          checkbox.checked = !checkbox.checked;
        }

        const isChecked = checkbox.checked;
        saveCheckState(id, isChecked);

        if (isChecked) {
          card.classList.add('checked');
        } else {
          card.classList.remove('checked');
        }

        updateChecklistProgress();
      });
    });
  }

  /**
   * LocalStorage Helpers for Checklist
   */
  function getStoredCheckState(id) {
    try {
      return localStorage.getItem(`trip_checklist_${id}`) === 'true';
    } catch (e) {
      return false;
    }
  }

  function saveCheckState(id, isChecked) {
    try {
      localStorage.setItem(`trip_checklist_${id}`, isChecked ? 'true' : 'false');
    } catch (e) {
      console.warn('LocalStorage unavailable or restricted:', e);
    }
  }

  function updateChecklistProgress() {
    let totalItems = 0;
    let checkedItems = 0;

    if (!state.checklist.checklist_sections) return;

    state.checklist.checklist_sections.forEach(cat => {
      cat.groups.forEach(group => {
        group.items.forEach(item => {
          totalItems++;
          if (getStoredCheckState(item.id)) {
            checkedItems++;
          }
        });
      });
    });

    const percentage = totalItems > 0 ? Math.round((checkedItems / totalItems) * 100) : 0;

    if (elements.checklistProgressBar) {
      elements.checklistProgressBar.style.width = `${percentage}%`;
    }

    if (elements.checklistProgressText) {
      elements.checklistProgressText.textContent = `${checkedItems} / ${totalItems} Completed (${percentage}%)`;
    }
  }

  /* ==========================================================================
     9. UTILITIES
     ========================================================================== */

  function escapeHTML(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function showLoadingState() {
    if (elements.itineraryContainer) elements.itineraryContainer.innerHTML = `<div style="text-align: center; padding: 2rem; color: var(--text-muted);">Loading itinerary data...</div>`;
    if (elements.restaurantsGrid) elements.restaurantsGrid.innerHTML = `<div style="text-align: center; padding: 2rem; color: var(--text-muted);">Loading restaurant data...</div>`;
    if (elements.budgetContainer) elements.budgetContainer.innerHTML = `<div style="text-align: center; padding: 2rem; color: var(--text-muted);">Loading budget data...</div>`;
  }

  function showErrorState(msg) {
    const errorHTML = `<div style="text-align: center; padding: 2rem; color: var(--badge-danger-text);">Error loading data: ${escapeHTML(msg)}</div>`;
    if (elements.itineraryContainer) elements.itineraryContainer.innerHTML = errorHTML;
    if (elements.restaurantsGrid) elements.restaurantsGrid.innerHTML = errorHTML;
    if (elements.budgetContainer) elements.budgetContainer.innerHTML = errorHTML;
    if (elements.checklistContainer) elements.checklistContainer.innerHTML = errorHTML;
  }

})();
