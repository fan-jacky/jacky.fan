import { resolvePayloadMediaUrl } from './api';
import { asArray, asRecord, asString, type CmsRecord } from './values';

// Lexical text format bitmask constants
const IS_BOLD = 1;
const IS_ITALIC = 2;
const IS_STRIKETHROUGH = 4;
const IS_UNDERLINE = 8;
const IS_CODE = 16;
const IS_SUBSCRIPT = 32;
const IS_SUPERSCRIPT = 64;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Coerce any CMS value to escaped text, so it is safe in text and attributes. */
function attr(value: unknown): string {
  return escapeHtml(asString(value));
}

/** Recursively apply all active Lexical format flags to a text node's content. */
function applyTextFormats(format: number, text: string): string {
  let content = escapeHtml(text);
  // Apply innermost to outermost so nesting is correct
  if (format & IS_CODE) content = `<code>${content}</code>`;
  if (format & IS_STRIKETHROUGH) content = `<s>${content}</s>`;
  if (format & IS_UNDERLINE) content = `<u>${content}</u>`;
  if (format & IS_ITALIC) content = `<em>${content}</em>`;
  if (format & IS_BOLD) content = `<strong>${content}</strong>`;
  if (format & IS_SUBSCRIPT) content = `<sub>${content}</sub>`;
  if (format & IS_SUPERSCRIPT) content = `<sup>${content}</sup>`;
  return content;
}

/** Render a Lexical `text` node, applying its bitmask format. */
function renderTextNode(node: CmsRecord): string {
  const text = asString(node.text);
  const format = typeof node.format === 'number' ? node.format : 0;
  return `<span>${applyTextFormats(format, text)}</span>`;
}

/** Render the children of any Lexical node. */
function renderChildren(children: unknown): string {
  return asArray(children).map((child) => renderLexicalNode(child)).join('');
}

/** Render a Lexical `link` node. */
function renderLinkNode(node: CmsRecord): string {
  const fields = asRecord(node.fields);
  const href = asString(fields.url) || asString(fields.href) || '#';
  const targetAttr = fields.newTab === true ? ' target="_blank" rel="noopener noreferrer"' : '';
  return `<a href="${attr(href)}"${targetAttr}>${renderChildren(node.children)}</a>`;
}

/** Render a Lexical `list` node (unordered or ordered). */
function renderListNode(node: CmsRecord): string {
  // Lexical sometimes serializes a nested list as a sibling of listitem nodes
  // rather than as a child of the preceding listitem. Merge it back so the HTML
  // is <li>text<ul>…</ul></li> rather than bare <ul> inside <ul>.
  const normalized: CmsRecord[] = [];

  for (const rawChild of asArray(node.children)) {
    const child = asRecord(rawChild);
    if (child.type === 'list' && normalized.length > 0) {
      const previous = normalized[normalized.length - 1];
      normalized[normalized.length - 1] = {
        ...previous,
        children: [...asArray(previous.children), child],
      };
    } else {
      normalized.push(child);
    }
  }

  const children = normalized
    .map((child) => {
      if (child.type === 'listitem') return renderListItemNode(child);
      // Fallback: a list node that has no preceding sibling — wrap in <li>
      if (child.type === 'list') return `<li>${renderListNode(child)}</li>`;
      return '';
    })
    .join('');

  if (node.listType === 'bullet') return `<ul>${children}</ul>`;
  return `<ol>${children}</ol>`;
}

/** Render a Lexical `listitem` node. */
function renderListItemNode(node: CmsRecord): string {
  return `<li>${renderChildren(node.children)}</li>`;
}

function renderParagraphNode(node: CmsRecord): string {
  return `<p>${renderChildren(node.children)}</p>`;
}

function renderHeadingNode(node: CmsRecord): string {
  // Lexical headings use `tag`: "h1" | "h2" | ... | "h6"
  const tag = asString(node.tag);
  const safeTag = /^(h[1-6])$/.test(tag) ? tag : 'h2';
  return `<${safeTag}>${renderChildren(node.children)}</${safeTag}>`;
}

function renderQuoteNode(node: CmsRecord): string {
  return `<blockquote>${renderChildren(node.children)}</blockquote>`;
}

function renderCodeNode(node: CmsRecord): string {
  // Lexical code blocks wrap content in text children
  const language = asString(node.language);
  const langAttr = language ? ` data-language="${attr(language)}"` : '';
  return `<pre${langAttr}><code>${renderChildren(node.children)}</code></pre>`;
}

function renderUploadNode(node: CmsRecord): string {
  // Populated when depth >= 1; value may also be a bare string ID
  const media = node.value;
  if (!media || typeof media === 'string') return '';

  const record = asRecord(media);
  const src = resolvePayloadMediaUrl(asString(record.url));
  // If we couldn't build an absolute URL, skip rendering the image
  if (!src || !src.startsWith('http')) return '';

  const alt = asString(record.alt);
  const width = typeof record.width === 'number' ? record.width : undefined;
  const height = typeof record.height === 'number' ? record.height : undefined;

  if (width && height) {
    return `<img src="${attr(src)}" alt="${attr(alt)}" width="${width}" height="${height}" loading="lazy" class="max-w-full h-auto" />`;
  }

  // Fallback when dimensions are not available
  return `<img src="${attr(src)}" alt="${attr(alt)}" loading="lazy" class="max-w-full h-auto" />`;
}

const nodeRenderers: Record<string, (node: CmsRecord) => string> = {
  text: renderTextNode,
  link: renderLinkNode,
  autolink: renderLinkNode,
  paragraph: renderParagraphNode,
  heading: renderHeadingNode,
  quote: renderQuoteNode,
  code: renderCodeNode,
  list: renderListNode,
  listitem: renderListItemNode,
  upload: renderUploadNode,
  horizontalrule: () => '<hr />',
  linebreak: () => '<br />',
  root: (node) => renderChildren(node.children),
};

/** Dispatch a single Lexical node to the appropriate renderer. */
function renderLexicalNode(value: unknown): string {
  const node = asRecord(value);
  const type = asString(node.type);
  if (!type) return '';

  const renderer = nodeRenderers[type];
  return renderer ? renderer(node) : '';
}

/**
 * Convert a Payload CMS Lexical rich-text value into an HTML string.
 *
 * Accepts either:
 *  - A SerializedEditorState object (`{ root: { children: [...] } }`)
 *  - An array of Lexical nodes (already-extracted `root.children`)
 *  - A single Lexical node
 */
function getRichTextBlocks(value: unknown): string {
  if (!value) return '';

  const node = asRecord(value);
  const root = asRecord(node.root);
  // Full SerializedEditorState: { root: { children: [...] } }
  if (root.children) {
    return asArray(root.children).map((child) => getRichTextBlocks(child)).join('');
  }

  return renderLexicalNode(node);
}

/** Normalize a rich-text value into an array of Lexical nodes. */
function richTextNodes(value: unknown): unknown[] {
  if (!value) return [];
  if (Array.isArray(value)) return value;

  const root = asRecord(asRecord(value).root);
  return asArray(root.children);
}

export { getRichTextBlocks, richTextNodes, escapeHtml, attr };
