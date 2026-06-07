import axios from 'axios';
import cheerio from 'react-native-cheerio';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BASE_URL = 'https://strav.nasejidelna.cz/0372';
const LOGIN_PAGE = `${BASE_URL}/login`;
const LOGIN_ACTION = `${BASE_URL}/j_spring_security_check`;
const MONTH_PAGE = `${BASE_URL}/faces/secured/month.jsp`;
const ORDER_BASE = `${BASE_URL}/faces/secured/`;
const HISTORY_PAGE = `${BASE_URL}/faces/secured/objednavky.jsp`;

const SESSION_KEY = '@jidelna_session_v1';
const REQUEST_GAP_MS = 1500;

class JidelnaService {
  constructor() {
    this.sessionCookies = '';
    this.sessionUser = '';
    this.isInitialized = false;
    this.queue = [];
    this.isProcessingQueue = false;
  }

  async wait(ms) {
    await new Promise(resolve => setTimeout(resolve, ms));
  }

  async processQueue() {
    if (this.isProcessingQueue) {
      return;
    }

    this.isProcessingQueue = true;

    try {
      while (this.queue.length > 0) {
        const { task, resolve, reject } = this.queue.shift();

        try {
          const value = await task();
          resolve(value);
        } catch (error) {
          reject(error);
        }

        // The backend needs a short cool-down even after the HTTP response arrives.
        if (this.queue.length > 0) {
          await this.wait(REQUEST_GAP_MS);
        }
      }
    } finally {
      this.isProcessingQueue = false;

      if (this.queue.length > 0) {
        this.processQueue();
      }
    }
  }

  async enqueue(task) {
    return new Promise((resolve, reject) => {
      this.queue.push({ task, resolve, reject });
      this.processQueue();
    });
  }

  async init() {
    if (this.isInitialized) return;
    try {
      const saved = await AsyncStorage.getItem(SESSION_KEY);
      if (saved) {
        const { cookies, user } = JSON.parse(saved);
        this.sessionCookies = cookies;
        this.sessionUser = user;
        console.log('Session loaded for user:', user);
      }
    } catch (e) {
      console.warn('Error loading session:', e);
    }
    this.isInitialized = true;
  }

  async saveSession(user) {
    try {
      this.sessionUser = user;
      await AsyncStorage.setItem(SESSION_KEY, JSON.stringify({
        cookies: this.sessionCookies,
        user: this.sessionUser
      }));
    } catch (e) {
      console.warn('Error saving session:', e);
    }
  }

  async clearSession() {
    this.sessionCookies = '';
    this.sessionUser = '';
    await AsyncStorage.removeItem(SESSION_KEY);
  }

  async validateSession(targetUser) {
    await this.init();
    if (!this.sessionCookies || this.sessionUser !== targetUser) {
      console.log('No valid session found in state or user mismatch.');
      return false;
    }
    try {
      // Try to fetch a page that requires login
      console.log('Validating session...');
      const resp = await axios.get(MONTH_PAGE, {
        headers: { 'Cookie': this.sessionCookies },
        maxRedirects: 0,
        validateStatus: (status) => status >= 200 && status < 400,
      });

      // If we got redirected to login
      if (resp.headers.location && resp.headers.location.includes('login')) {
        console.log('Session redirected to login.');
        return false;
      }

      // Check if the content is actually the login page
      const data = resp.data;
      if (typeof data === 'string') {
        if (data.includes('j_spring_security_check') || data.includes('loginForm')) {
          console.log('Session returned login page content.');
          return false;
        }
        if (data.includes('day-header') || data.includes('jidelnicek')) {
          console.log('Session is valid (found jidelnicek content).');
          return true;
        }
      }
      
      console.log('Session validation inconclusive, assuming invalid.');
      return false;
    } catch (e) {
      console.log('Session validation error:', e.message);
      return false;
    }
  }

  async login(username, password) {
    return this.enqueue(async () => {
      try {
        // Check if current session is still valid for THIS user
        const isValid = await this.validateSession(username);
        if (isValid) {
          console.log('Using existing session for:', username);
          return { reused: true };
        }

        // 1. Get CSRF token
        console.log('Fetching login page...');
        const firstResp = await axios.get(LOGIN_PAGE);
        this.updateCookies(firstResp.headers['set-cookie']);
        
        const $ = cheerio.load(firstResp.data);
        const csrfToken = $('input[name="_csrf"]').val();

        // 2. Perform Login
        console.log('Logging in...');
        const payload = new URLSearchParams();
        payload.append('j_username', username);
        payload.append('j_password', password);
        payload.append('terminal', 'false');
        payload.append('_csrf', csrfToken);
        payload.append('targetUrl', '/faces/secured/main.jsp?status=true&printer=&keyboard=');

        const loginResp = await axios.post(LOGIN_ACTION, payload.toString(), {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Cookie': this.sessionCookies,
            'Referer': LOGIN_PAGE,
          },
          maxRedirects: 0,
          validateStatus: (status) => status >= 200 && status < 400,
        });

        this.updateCookies(loginResp.headers['set-cookie']);

        if (loginResp.data.includes('login') || (loginResp.headers.location && loginResp.headers.location.includes('login'))) {
          throw new Error('Přihlášení selhalo. Zkontrolujte údaje.');
        }

        await this.saveSession(username);
        console.log('Login successful and session saved!');
        return { reused: false };
      } catch (error) {
        console.error('Login error:', error.message);
        throw error;
      }
    });
  }

  updateCookies(setCookieHeader) {
    if (setCookieHeader) {
      const newCookies = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
      const cookieMap = {};
      
      // Parse existing
      this.sessionCookies.split(';').forEach(c => {
        const parts = c.split('=');
        if (parts.length >= 2) {
          const name = parts[0].trim();
          const value = parts.slice(1).join('=').trim();
          if (name) cookieMap[name] = value;
        }
      });

      // Update with new
      newCookies.forEach(cookieStr => {
        const [fullCookie] = cookieStr.split(';');
        const parts = fullCookie.split('=');
        if (parts.length >= 2) {
          const name = parts[0].trim();
          const value = parts.slice(1).join('=').trim();
          if (name) cookieMap[name] = value;
        }
      });

      this.sessionCookies = Object.entries(cookieMap).map(([n, v]) => `${n}=${v}`).join('; ');
      console.log('Updated session cookies.');
    }
  }

  formatDate(date) {
    return date.toLocaleDateString('cs-CZ').replace(/\s/g, '');
  }

  normalizeMealName(mealText = '') {
    const fullText = mealText.replace(/\s+/g, ' ').trim();
    const parts = [];
    let current = '';
    let depth = 0;

    for (const char of fullText) {
      if (char === '(') depth++;
      else if (char === ')') depth--;

      if (char === ',' && depth === 0) {
        parts.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }

    parts.push(current.trim());
    const mainDish = (parts.length > 1 ? parts[1] : fullText)
      .trim()
      .replace(/^;+|;+$/g, '')
      .replace(/\s+/g, ' ')
      .toLowerCase();

    return mainDish;
  }

  async fetchUpcomingOrdersMap() {
    const firstResp = await axios.get(HISTORY_PAGE, {
      headers: { 'Cookie': this.sessionCookies }
    });

    const $ = cheerio.load(firstResp.data);
    const viewState = $('#javax\\.faces\\.ViewState').val();
    const csrfToken = $('input[name="_csrf"]').val();

    const startInput = $('input.datepicker').first();
    const endInput = $('input.datepicker').eq(1);
    const startName = startInput.attr('name') || 'content:filterDateForm:startDate';
    const endName = endInput.attr('name') || 'content:filterDateForm:endDate';

    const filterBtn = $('input[type="submit"][value="Filtrovat objednĂˇvky"]');
    const btnName = filterBtn.attr('name') || 'content:filterDateForm:j_id_jsp_1033084047_7pc4';

    const startDate = this.formatDate(new Date());
    const end = new Date();
    end.setMonth(end.getMonth() + 3);
    const endDate = this.formatDate(end);

    const payload = new URLSearchParams();
    payload.append('javax.faces.ViewState', viewState);
    payload.append('_csrf', csrfToken);
    payload.append('content:filterDateForm_SUBMIT', '1');
    payload.append(startName, startDate);
    payload.append(endName, endDate);
    payload.append(btnName, 'Filtrovat objednĂˇvky');

    const historyResp = await axios.post(HISTORY_PAGE, payload.toString(), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Cookie': this.sessionCookies,
        'Referer': HISTORY_PAGE
      }
    });

    const $$ = cheerio.load(historyResp.data);
    const upcomingOrders = {};

    $$('tr.mouseOutRow').each((i, row) => {
      const cols = $$(row).find('td');
      if (cols.length >= 3) {
        const datum = $$(cols[0]).text().trim();
        const fullText = $$(cols[2]).text().replace(/\s+/g, ' ').trim();
        const normalizedMeal = this.normalizeMealName(fullText);
        if (datum && normalizedMeal) {
          upcomingOrders[datum] = normalizedMeal;
        }
      }
    });

    return upcomingOrders;
  }

  async fetchMenu() {
    return this.enqueue(async () => {
      try {
        const response = await axios.get(MONTH_PAGE, {
          headers: { 'Cookie': this.sessionCookies }
        });
        const $ = cheerio.load(response.data);
        const days = [];

        $('.day-header').each((i, el) => {
          const dayDiv = $(el);
          const dayText = dayDiv.text().replace(/\s+/g, ' ').trim();
          const dateStr = dayDiv.attr('id').replace('day-', '');
          const orderContent = $(`#orderContent${dateStr}`);

          if (orderContent.length > 0) {
            const meals = [];
            orderContent.find('.jidelnicekItem').each((j, item) => {
              const label = $(item).find('.smallBoldTitle').text().trim() || `Oběd ${j + 1}`;
              const centerDiv = $(item).find('.jidWrapCenter').clone();
              centerDiv.find('sub').remove();
              const mealText = centerDiv.text().replace(/\s+/g, ' ').trim();
              
              const btn = $(item).find('a.button-link-main');
              const classes = btn.attr('class') || '';
              let status = 'none';
              if (classes.includes('ordered')) status = 'ordered';
              else if (classes.includes('disabled')) status = 'disabled';
              else if (classes.includes('enabled')) status = 'enabled';

              const onclick = btn.attr('onclick') || '';
              const match = onclick.match(/ajaxOrder\(this,\s*'([^']+)'/);
              const orderUrl = match ? match[1].replace(/&amp;/g, '&') : null;

              meals.push({ label, mealText, status, orderUrl });
            });

            days.push({ date: dateStr, dayText, meals });
          }
        });

        const needsHistoryFallback = days.some(day =>
          day.meals.some(meal => meal.status === 'disabled') &&
          !day.meals.some(meal => meal.status === 'ordered')
        );

        if (needsHistoryFallback) {
          try {
            const upcomingOrders = await this.fetchUpcomingOrdersMap();
            days.forEach(day => {
              const orderedMealName = upcomingOrders[day.date];
              if (!orderedMealName || day.meals.some(meal => meal.status === 'ordered')) {
                return;
              }

              const matchedMeal = day.meals.find(meal => this.normalizeMealName(meal.mealText) === orderedMealName);
              if (matchedMeal) {
                matchedMeal.status = 'ordered';
              }
            });
          } catch (historyError) {
            console.warn('History fallback failed:', historyError.message);
          }
        }

        return days;
      } catch (error) {
        console.error('Fetch menu error:', error.message);
        throw error;
      }
    });
  }

  async order(date, orderRelativeUrl) {
    return this.enqueue(async () => {
      try {
        const url = ORDER_BASE + orderRelativeUrl;
        const response = await axios.get(url, {
          headers: { 
            'Cookie': this.sessionCookies,
            'Referer': MONTH_PAGE
          }
        });
        return response.status === 200;
      } catch (error) {
        console.error('Order error:', error.message);
        return false;
      }
    });
  }

  async fetchHistory(startDate = '01.01.2023') {
    return this.enqueue(async () => {
      try {
        console.log('Fetching history page for tokens...');
        const firstResp = await axios.get(HISTORY_PAGE, {
          headers: { 'Cookie': this.sessionCookies }
        });
        
        const $ = cheerio.load(firstResp.data);
        const viewState = $('#javax\\.faces\\.ViewState').val();
        const csrfToken = $('input[name="_csrf"]').val();
        
        // Dynamic names
        const startInput = $('input.datepicker').first();
        const endInput = $('input.datepicker').eq(1);
        const startName = startInput.attr('name') || 'content:filterDateForm:startDate';
        const endName = endInput.attr('name') || 'content:filterDateForm:endDate';
        
        const filterBtn = $('input[type="submit"][value="Filtrovat objednávky"]');
        const btnName = filterBtn.attr('name') || 'content:filterDateForm:j_id_jsp_1033084047_7pc4';

        const endDate = new Date().toLocaleDateString('cs-CZ').replace(/\s/g, ''); // DD.MM.YYYY

        const payload = new URLSearchParams();
        payload.append('javax.faces.ViewState', viewState);
        payload.append('_csrf', csrfToken);
        payload.append('content:filterDateForm_SUBMIT', '1');
        payload.append(startName, startDate);
        payload.append(endName, endDate);
        payload.append(btnName, 'Filtrovat objednávky');

        console.log('Fetching filtered history...');
        const historyResp = await axios.post(HISTORY_PAGE, payload.toString(), {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Cookie': this.sessionCookies,
            'Referer': HISTORY_PAGE
          }
        });

        const $$ = cheerio.load(historyResp.data);
        const orders = [];
        
        $$('tr.mouseOutRow').each((i, row) => {
          const cols = $$(row).find('td');
          if (cols.length >= 8) {
            const datum = $$(cols[0]).text().trim();
            const fullText = $$(cols[2]).text().replace(/\s+/g, ' ').trim();
            
            // Extract main dish (part between 1st and 2nd comma)
            const parts = [];
            let current = "";
            let depth = 0;
            for (let char of fullText) {
              if (char === '(') depth++;
              else if (char === ')') depth--;
              if (char === ',' && depth === 0) {
                parts.push(current.trim());
                current = "";
              } else {
                current += char;
              }
            }
            parts.push(current.trim());

            let mainDish = parts.length > 1 ? parts[1] : fullText;
            mainDish = mainDish.trim().replace(/^;+|;+$/g, '').replace(/\s+/g, ' ').trim();

            orders.push({ datum, jidlo: mainDish });
          }
        });

        return orders;
      } catch (error) {
        console.error('Fetch history error:', error.message);
        throw error;
      }
    });
  }
}

export default new JidelnaService();
