/*
 * Tests for TODO-231 (theme toggle). AC-1 to AC-3 come from the ticket.
 * AC-4 comes from the planning chat: dark is the default and the OS setting is ignored.
 */
const fs = require('fs');
const path = require('path');
const { loadApp, APP_PATH } = require('./setup/loadApp');

const CSS_PATH = path.resolve(path.dirname(APP_PATH), 'style.css');
const root = () => document.documentElement;
const button = () => document.getElementById('theme-toggle');

beforeEach(() => {
  window.localStorage.clear();
  root().removeAttribute('data-theme');
  delete window.matchMedia;
});

describe('AC-4: dark is the default', () => {
  test('with nothing stored, the page is dark and the button offers light', async () => {
    await loadApp();
    expect(root().getAttribute('data-theme')).toBe('dark');
    expect(button().textContent).toBe('Light theme');
  });

  test('the OS setting is ignored', async () => {
    window.matchMedia = jest.fn((query) => ({
      matches: query.includes('light'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {}
    }));
    await loadApp();
    expect(root().getAttribute('data-theme')).toBe('dark');
    expect(window.matchMedia).not.toHaveBeenCalled();
  });

  test('an invalid stored value gives dark', async () => {
    window.localStorage.setItem('theme', 'blue');
    await loadApp();
    expect(root().getAttribute('data-theme')).toBe('dark');
  });

  test('a localStorage that throws gives dark, and the toggle still works', async () => {
    const getItem = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    const setItem = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    try {
      await loadApp();
      expect(root().getAttribute('data-theme')).toBe('dark');
      button().click();
      expect(root().getAttribute('data-theme')).toBe('light');
    } finally {
      getItem.mockRestore();
      setItem.mockRestore();
    }
  });
});

describe('AC-1: the toggle button', () => {
  test('exists in the header', async () => {
    await loadApp();
    expect(button()).not.toBeNull();
    expect(document.getElementById('app-header').contains(button())).toBe(true);
  });

  test('a click switches the theme, and the label names the next theme', async () => {
    await loadApp();
    button().click();
    expect(root().getAttribute('data-theme')).toBe('light');
    expect(button().textContent).toBe('Dark theme');
    expect(button().getAttribute('aria-label')).toBe('Dark theme');
    button().click();
    expect(root().getAttribute('data-theme')).toBe('dark');
    expect(button().textContent).toBe('Light theme');
  });
});

describe('AC-3: persistence', () => {
  test('a click stores the choice', async () => {
    await loadApp();
    button().click();
    expect(window.localStorage.getItem('theme')).toBe('light');
    button().click();
    expect(window.localStorage.getItem('theme')).toBe('dark');
  });

  test('a stored light theme is restored on load', async () => {
    window.localStorage.setItem('theme', 'light');
    await loadApp();
    expect(root().getAttribute('data-theme')).toBe('light');
    expect(button().textContent).toBe('Dark theme');
  });
});

describe('AC-2: CSS variables, no colour in JavaScript', () => {
  const css = fs.readFileSync(CSS_PATH, 'utf8');
  const colour = /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/;

  // Split the stylesheet into the two theme blocks and the rest.
  const darkMatch = css.match(/:root\s*\{[^}]*\}/);
  const lightMatch = css.match(/:root\[data-theme="light"\]\s*\{[^}]*\}/);
  const rest = css.replace(darkMatch ? darkMatch[0] : '', '').replace(lightMatch ? lightMatch[0] : '', '');

  test('both theme blocks exist', () => {
    expect(darkMatch).not.toBeNull();
    expect(lightMatch).not.toBeNull();
  });

  test('no colour literal outside the theme blocks', () => {
    const withoutComments = rest.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(withoutComments).not.toMatch(colour);
  });

  test('app.js has no colour literal', () => {
    const js = fs.readFileSync(APP_PATH, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(js).not.toMatch(colour);
  });

  test('chart rules use variables', () => {
    ['.chart-svg .bar', '.chart-svg .bar.warn', '.chart-svg .bar-label', '.chart-svg .bar-value'].forEach((selector) => {
      const escaped = selector.replace(/\./g, '\\.');
      const rule = css.match(new RegExp(escaped + '\\s*\\{([^}]*)\\}'));
      expect(rule).not.toBeNull();
      expect(rule[1]).toMatch(/fill:\s*var\(--/);
    });
  });

  test('both theme blocks define every variable that the page uses', () => {
    const used = new Set((rest.match(/var\((--[a-z0-9-]+)\)/g) || []).map((m) => m.slice(4, -1)));
    expect(used.size).toBeGreaterThan(0);
    used.forEach((name) => {
      expect(darkMatch[0]).toContain(name + ':');
      expect(lightMatch[0]).toContain(name + ':');
    });
  });

  test('the charts keep their content after a toggle', async () => {
    await loadApp();
    const before = document.getElementById('chart-on-time').innerHTML;
    button().click();
    expect(document.getElementById('chart-on-time').innerHTML).toBe(before);
    expect(document.querySelectorAll('#chart-tickets .bar').length).toBeGreaterThan(0);
  });
});
