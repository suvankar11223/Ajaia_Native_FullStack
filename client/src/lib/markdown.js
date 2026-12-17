import TurndownService from 'turndown';

const markdown = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-' });
markdown.addRule('underline', {
  filter: 'u',
  replacement: (text) => '<u>' + text + '</u>',
});

export function exportMarkdown(title, content) {
  const invalidFilenameCharacter = /[<>:"/\\|?*]/;
  const cleaned = Array.from((title || '').trim(), (character) =>
    invalidFilenameCharacter.test(character) || character.charCodeAt(0) < 32 ? '-' : character,
  ).join('').replace(/[. ]+$/, '');
  const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;
  const name = reserved.test(cleaned) ? '_' + cleaned : cleaned;
  const url = URL.createObjectURL(new Blob([markdown.turndown(content)], { type: 'text/markdown;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = (name || 'document') + '.md';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
