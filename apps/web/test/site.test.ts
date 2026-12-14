import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SITE_DESCRIPTION, SITE_TITLE } from '../site';

// Search engines and link previews cut a title past about 60 characters and a description past
// about 160, and meta-tag checkers mark them down for it.
describe("drafter.dev's title and description", () => {
  it('keep the title to 60 characters', () => {
    expect(SITE_TITLE.length).toBeLessThanOrEqual(60);
  });

  // A search result cuts a description near 920px, about 145 characters of this text.
  it('keep the description to 145 characters, with free and no account first', () => {
    expect(SITE_DESCRIPTION.length).toBeLessThanOrEqual(145);
    expect(SITE_DESCRIPTION).toMatch(/^Free, no account\./);
  });

  it('still say Fountain first, and name novels', () => {
    expect(SITE_TITLE).toMatch(/Fountain-first/);
    expect(SITE_DESCRIPTION).toMatch(/novels/);
  });
});

// The loading page says the description in its body, for search engines and anyone without
// JavaScript (e2e/home.spec.ts checks the served page). Changing one and not the other went
// unnoticed until the browser tests ran (2026-12-14), so they are tied here too.
describe('the loading page', () => {
  it('says the site’s description, word for word', () => {
    const html = readFileSync(new URL('../app/spa-loading-template.html', import.meta.url), 'utf8');
    expect(html).toContain(`<p>${SITE_DESCRIPTION}</p>`);
  });
});
