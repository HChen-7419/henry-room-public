import { COLLECTIONS, FEATURED_POST, SITE } from './site';

export const HERO_EN = {
  eyebrow: "HENRY'S ROOM",
  title: 'Stay curious. Keep making progress.',
  subtitle: 'Technology practice · Observations · Notes on getting better',
};
export const SITE_EN = {
  ...SITE,
  title: "Henry's Room",
  tagline: HERO_EN.subtitle,
  description: "Henry's Room, public source edition. Notes on technology, design, and everyday life.",
};
export const FEATURED_POST_EN = FEATURED_POST;
export const HOME_STATUS_EN = { location: 'Public source edition' };

export const NOW_EN = {
  updated: 'November 28, 2026',
  intro: 'Three pieces are on the desk: one on typography, one on search, and one about a walk.',
  items: [
    { label: 'Making', text: 'Sorting the sample articles into their collections.' },
    { label: 'Reading', text: 'Looking again at how printed journals arrange their contents.' },
    { label: 'Writing', text: 'Taking notes on a walk without a planned destination.' },
  ],
  note: 'This sample Now page is separate from the updates on the original site.',
};

export const ABOUT_EN = {
  role: "Henry's Room · Public source edition",
  intro: 'A personal space built around writing and reading.',
  paragraphs: [
    "Writing is at the center of Henry's Room. A piece can surface in recent writing, a collection, or the archive. Once you open it, the page gives the words your attention.",
    'This is the public source edition. Its three sample pieces are about typography, search, and walking. They are not excerpts from the original site.',
  ],
  topics: [
    { name: 'Technology', text: 'Making a small solution repeatable and verifiable.' },
    { name: 'Design', text: 'Space, hierarchy, and knowing when an interface should be quiet.' },
    { name: 'Notes', text: 'Noticing ordinary moments worth keeping.' },
  ],
  blogText: 'Astro generates the pages, search index, and feeds. Read-later items and reading history stay in the current browser.',
  quote: 'Content first, restrained interactions, data kept where it belongs.',
};

export const COLLECTIONS_SECTION_EN = {
  title: 'Threads & Trails',
  note: 'Turning scattered posts into lines of thought that can keep growing.',
};
const english = [
  { title: 'Building & Tinkering', description: 'Experiments in keeping a small website simple.' },
  { title: 'Design & Taste', description: 'Space, hierarchy, and the details of reading at length.' },
  { title: 'Life & Reflection', description: 'A place for noticing and recording ordinary things.' },
];
export const COLLECTIONS_EN = COLLECTIONS.map((collection, index) => ({ ...collection, ...english[index] }));
