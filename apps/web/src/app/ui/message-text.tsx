import { splitMessageLinks } from '../../../../../packages/contracts/message-links';

export function MessageText({ content }: { content: string }) {
  return <>{splitMessageLinks(content).map((part, index) => typeof part === 'string'
    ? part
    : <a key={index} href={part.url} target="_blank" rel="noopener noreferrer">{part.label}</a>)}</>;
}
