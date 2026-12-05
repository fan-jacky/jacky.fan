import { resolvePayloadMediaUrl } from './api';
import { getRichTextBlocks, richTextNodes, attr, escapeHtml } from './rich-text';
import { asArray, asBoolean, asRecord, asString, blockType, type CmsRecord } from './values';
import type { ProjectDocument } from './types';

type RichSection = { name: string; content: unknown[] };
type StackItem = { label: string; iconUrl: string };
type ScopedItem = { label: string; value: string };
type FeatureItem = { title: string; desc: string; iconText?: unknown };
type Button = { href: string; label: string; external: boolean; primary: boolean };

function sectionContainer(inner: string, opts: { topSpacing?: boolean; extraClassName?: string } = {}) {
  const { topSpacing = true, extraClassName = '' } = opts;
  const spacing = topSpacing ? 'my-12 md:my-16' : 'mb-12 md:mb-16';
  return `<section class="section-shell${extraClassName ? ` ${extraClassName}` : ''}"><div class="section-shell__container container ${spacing} xl:pr-[30%] 2xl:pr-[20%]">${inner}</div></section>`;
}

function findSection(contents: unknown[], type: string): CmsRecord {
  return asRecord(contents.find((block) => blockType(block) === type));
}

function buttonFrom(block: CmsRecord, prefix: 'primary' | 'secondary'): Button | null {
  const text = asString(block[`${prefix}ButtonText`]);
  const url = asString(block[`${prefix}ButtonUrl`]);
  if (!text || !url) return null;

  return {
    href: url,
    label: text,
    external: asBoolean(block[`${prefix}ButtonExternal`]),
    primary: prefix === 'primary',
  };
}

function renderHero(title: string, desc: string, tags: string[], imageUrl: string): string {
  const heroImage = imageUrl
    ? `<div class="browser-frame__body"><img src="${attr(imageUrl)}" alt="${attr(title || 'Project image')}" class="object-cover object-top" style="position: absolute; inset: 0; width: 100%; height: 100%;" /></div>`
    : '<div class="project-detail__mockup-gradient"></div>';

  return (
    `<section class="slide project-detail project-detail--hero">` +
    `<div class="geo-circle sm" style="top: 10%; right: 8%"></div>` +
    `<div class="container">` +
    `<a href="/projects" class="project-detail__back-link"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" aria-hidden="true" data-slot="icon" class="project-detail__back-icon"><path stroke-linecap="round" stroke-linejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" /></svg>Back to Projects</a>` +
    `<div class="project-detail__tags">${tags.map((tag) => `<span class="project-detail__tag">${escapeHtml(tag)}</span>`).join('')}</div>` +
    `<h2 class="slide__headline reveal" style="margin-bottom: 0.5rem">${escapeHtml(title)}</h2>` +
    `<p class="project-detail__subtitle reveal">${escapeHtml(desc)}</p>` +
    `<div class="project-detail__mockup reveal">${heroImage}</div>` +
    `</div></section>`
  );
}

function renderOverview(overviewSection: CmsRecord, overviewBody: string, desc: string): string {
  const body = overviewBody.length > 0 ? overviewBody : desc ? `<p>${escapeHtml(desc)}</p>` : '';
  const label = asString(overviewSection.label) || 'Overview';
  const title = asString(overviewSection.title) || 'Why this project?';
  const subtitle = asString(overviewSection.subtitle) || 'The context, constraints, and value behind the work.';
  const scopeTitle = asString(overviewSection.scopeTitle) || 'Project Scope';
  const scope = asArray(overviewSection.scopeItems)
    .map((raw) => asRecord(raw))
    .filter((item) => asString(item.label) && asString(item.value)) as ScopedItem[];

  return (
    `<section class="slide slide--tinted">` +
    `<div class="geo-dots" style="top: 0; right: 0; width: 280px; height: 100%"></div>` +
    `<div class="container">` +
    `<span class="slide__label reveal">${escapeHtml(label)}</span>` +
    `<h2 class="slide__headline reveal">${escapeHtml(title)}</h2>` +
    `<p class="slide__subtitle reveal" style="margin-bottom: 3rem">${escapeHtml(subtitle)}</p>` +
    `<div class="about-grid reveal">` +
    `<div class="about-bio">${body}</div>` +
    `<aside class="about-sidebar">` +
    `<div class="info-card reveal">` +
    `<h3>${escapeHtml(scopeTitle)}</h3>` +
    `<ul class="info-list">${scope.map((item) => `<li><span class="info-label">${escapeHtml(asString(item.label))}</span><span class="info-value">${escapeHtml(asString(item.value))}</span></li>`).join('')}</ul>` +
    `</div></aside></div></div></section>`
  );
}

function renderGallery(carouselBlocks: unknown[], galleryItems: unknown[]): string {
  if (galleryItems.length === 0) return '';

  const carouselBlock = asRecord(carouselBlocks[0]);
  const gallery = galleryItems.map((raw) => {
    const item = asRecord(raw);
    const media = item.media;
    const mediaUrl = resolvePayloadMediaUrl(typeof media === 'string' ? media : asString(asRecord(media).url));
    const isVideo = mediaUrl ? /\.(webm|mp4)(\?|$)/i.test(mediaUrl) : false;

    let body: string;
    if (mediaUrl && isVideo) {
      body = `<video src="${attr(mediaUrl)}" autoplay loop muted playsinline class="browser-frame__video"></video>`;
    } else if (mediaUrl) {
      body = `<img src="${attr(mediaUrl)}" alt="${attr(asString(item.desc) || 'Project screenshot')}" class="object-cover object-top" style="position: absolute; inset: 0; width: 100%; height: 100%;" loading="lazy" />`;
    } else {
      body = '<div class="browser-frame__placeholder"><div class="browser-frame__placeholder-grid"><div class="browser-frame__placeholder-column"><div class="browser-frame__placeholder-image"></div><div class="browser-frame__placeholder-line"></div></div><div class="browser-frame__placeholder-column"><div class="browser-frame__placeholder-image"></div><div class="browser-frame__placeholder-line"></div></div></div></div>';
    }

    return `<div class="browser-frame"><div class="browser-frame__body">${body}</div><div class="browser-frame__caption">${escapeHtml(asString(item.desc) || 'Project media')}</div></div>`;
  }).join('');

  const label = asString(carouselBlock.label) || 'Screenshots';
  const title = asString(carouselBlock.title) || 'A look inside';
  const subtitle = asString(carouselBlock.subtitle) || 'Key screens and visuals from the implementation.';

  return (
    `<section class="slide">` +
    `<div class="geo-circle md" style="bottom: -30px; right: -40px"></div>` +
    `<div class="container">` +
    `<span class="slide__label reveal">${escapeHtml(label)}</span>` +
    `<h2 class="slide__headline reveal">${escapeHtml(title)}</h2>` +
    `<p class="slide__subtitle reveal" style="margin-bottom: 2.5rem">${escapeHtml(subtitle)}</p>` +
    `<div class="browser-frame-gallery reveal-stagger">${gallery}</div>` +
    `</div></section>`
  );
}

function renderFeatures(featureSection: CmsRecord, features: FeatureItem[]): string {
  if (features.length === 0) return '';

  const cards = features.map((feature, index) =>
    `<div class="project-feature"><div class="project-feature-icon"><span>${escapeHtml(asString(feature.iconText) || String(index + 1))}</span></div><h4>${escapeHtml(asString(feature.title))}</h4><p>${escapeHtml(asString(feature.desc))}</p></div>`,
  ).join('');

  const label = asString(featureSection.label) || 'Key Features';
  const title = asString(featureSection.title) || 'What makes it shine';
  const subtitle = asString(featureSection.subtitle) || 'The parts of the implementation worth calling out.';

  return (
    `<section class="slide slide--tinted">` +
    `<div class="geo-dots" style="top: 0; right: 0; width: 240px; height: 100%"></div>` +
    `<div class="container">` +
    `<span class="slide__label reveal">${escapeHtml(label)}</span>` +
    `<h2 class="slide__headline reveal">${escapeHtml(title)}</h2>` +
    `<p class="slide__subtitle reveal" style="margin-bottom: 3rem">${escapeHtml(subtitle)}</p>` +
    `<div class="project-features reveal-stagger">${cards}</div>` +
    `</div></section>`
  );
}

function renderBuildNotes(richSections: RichSection[]): string {
  if (richSections.length === 0) return '';

  const sections = richSections.map((section) =>
    `<div style="margin-bottom: 2rem"><h3 style="margin-bottom: 1rem">${escapeHtml(section.name)}</h3><article class="prose max-w-none">${section.content.map((content) => getRichTextBlocks(content)).join('')}</article></div>`,
  ).join('');

  return sectionContainer(
    `<span class="slide__label reveal">Build Notes</span>` +
    `<h2 class="slide__headline reveal">Implementation details</h2>` +
    `<div class="about-bio reveal" style="max-width: 760px">${sections}</div>`,
    { topSpacing: false, extraClassName: 'py-12 md:py-16' },
  );
}

function renderTechStack(stackSection: CmsRecord, stack: StackItem[], stackButtons: Button[], primaryLinks: Button[]): string {
  if (stack.length === 0) return '';

  const stackItems = stack.map((item) =>
    item.iconUrl
      ? `<div class="tech-stack-grid__item"><img src="${attr(item.iconUrl)}" alt="${attr(item.label)}" width="24" height="24" loading="lazy" /><span>${escapeHtml(item.label)}</span></div>`
      : `<div class="tech-stack-grid__item"><span class="tech-stack-grid__icon-placeholder">${escapeHtml(item.label.slice(0, 2).toUpperCase())}</span><span>${escapeHtml(item.label)}</span></div>`,
  ).join('');

  const buttons = (stackButtons.length > 0 ? stackButtons : primaryLinks).map((link, index) => {
    const external = link.href.startsWith('http');
    const cls = link.primary || index === 0 ? 'btn btn-primary' : 'btn btn-outline';
    const targetAttr = external ? ' target="_blank" rel="noopener"' : '';
    return `<a href="${attr(link.href)}"${targetAttr} class="${cls}">${escapeHtml(link.label)}</a>`;
  }).join('');

  const buttonsRow = (stackButtons.length > 0 || primaryLinks.length > 0)
    ? `<div class="reveal" style="margin-top: 3rem; display: flex; gap: 0.75rem; flex-wrap: wrap; align-items: center">${buttons}</div>`
    : '';

  const label = asString(stackSection.label) || 'Tech Stack';
  const title = asString(stackSection.title) || 'Built with';
  const subtitle = asString(stackSection.subtitle) || 'The tools chosen for performance, DX, and maintainability.';

  return (
    `<section class="slide">` +
    `<div class="geo-circle md" style="top: 0; left: -40px"></div>` +
    `<div class="container">` +
    `<span class="slide__label reveal">${escapeHtml(label)}</span>` +
    `<h2 class="slide__headline reveal">${escapeHtml(title)}</h2>` +
    `<p class="slide__subtitle reveal" style="margin-bottom: 2.5rem">${escapeHtml(subtitle)}</p>` +
    `<div class="tech-stack-grid reveal-stagger">${stackItems}</div>` +
    buttonsRow +
    `</div></section>`
  );
}

function renderCta(ctaSection: CmsRecord, buttons: Button[]): string {
  if (!asString(ctaSection.blockType)) return '';

  const actions = buttons.map((link) => {
    const cls = link.primary ? 'btn btn-primary' : 'btn btn-outline';
    const targetAttr = link.external ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `<a href="${attr(link.href)}"${targetAttr} class="${cls}">${escapeHtml(link.label)}</a>`;
  }).join('');

  return (
    `<section class="slide slide--dark">` +
    `<div class="geo-circle lg" style="border-color: rgba(245,243,239,0.06); top: -80px; right: -80px"></div>` +
    `<div class="geo-accent" style="top: auto; bottom: -100px; left: -80px"></div>` +
    `<div class="container">` +
    `<span class="slide__label reveal" style="color: rgba(245,243,239,0.5)">${escapeHtml(asString(ctaSection.label))}</span>` +
    `<h2 class="slide__headline reveal">${escapeHtml(asString(ctaSection.title))}</h2>` +
    `<p class="slide__subtitle reveal" style="margin-bottom: 2rem">${escapeHtml(asString(ctaSection.subtitle))}</p>` +
    `<div class="reveal" style="display: flex; gap: 0.75rem; flex-wrap: wrap">${actions}</div>` +
    `</div></section>`
  );
}

export function renderProjectDetail(project: ProjectDocument): string {
  const title = asString(project.title);
  const desc = asString(project.desc);
  const tags = asArray(project.tags).map((tag) => asString(tag));
  const links = asArray(project.links).map((link) => asRecord(link));
  const contents = asArray(project.contents);
  const imageUrl = resolvePayloadMediaUrl(
    typeof project.img === 'string' ? project.img : asString(asRecord(project.img).url),
  );

  const overviewSection = findSection(contents, 'projectOverviewSection');
  const featureSection = findSection(contents, 'projectFeatureGridSection');
  const stackSection = findSection(contents, 'projectTechStackSection');
  const ctaSection = findSection(contents, 'projectCtaSection');

  const richSections: RichSection[] = contents
    .filter((block) => blockType(block) === 'projectContents')
    .map((block, index) => {
      const record = asRecord(block);
      return {
        name: asString(record.name) || `Section ${index + 1}`,
        content: richTextNodes(record.contents),
      };
    });

  const carouselBlocks = contents.filter((block) => blockType(block) === 'projectsCarousel');
  const galleryItems = carouselBlocks.flatMap((block) => asArray(asRecord(block).items));

  const overviewBody = richTextNodes(overviewSection.content).map((content) => getRichTextBlocks(content)).join('');

  const features = asArray(featureSection.items)
    .map((raw) => asRecord(raw))
    .filter((item) => asString(item.title) && asString(item.desc)) as FeatureItem[];

  const stack: StackItem[] = asArray(stackSection.items)
    .map((raw) => {
      const item = asRecord(raw);
      const icon = asRecord(item.icon);
      return {
        label: asString(item.label),
        iconUrl: asString(icon.url) ? resolvePayloadMediaUrl(asString(icon.url)) : '',
      };
    })
    .filter((item) => item.label);

  const primaryLinks: Button[] = links
    .filter((link) => asString(link.links))
    .map((link) => ({
      href: asString(link.links),
      label: asString(link.name) || 'Open link',
      external: false,
      primary: false,
    }));

  const stackButtons = [buttonFrom(stackSection, 'primary'), buttonFrom(stackSection, 'secondary')]
    .filter((button): button is Button => Boolean(button));
  const ctaButtons = [buttonFrom(ctaSection, 'primary'), buttonFrom(ctaSection, 'secondary')]
    .filter((button): button is Button => Boolean(button));

  const parts = [
    renderHero(title, desc, tags, imageUrl),
    renderOverview(overviewSection, overviewBody, desc),
    renderGallery(carouselBlocks, galleryItems),
    renderFeatures(featureSection, features),
    renderBuildNotes(richSections),
    renderTechStack(stackSection, stack, stackButtons, primaryLinks),
    renderCta(ctaSection, ctaButtons),
  ];

  return parts.join('');
}

export type { ProjectDocument };
