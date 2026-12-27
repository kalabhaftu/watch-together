import { roomExampleSources } from './room-example-sources';

export function RoomExampleSourcePicker({ disabled, onSelect }: {
  disabled: boolean;
  onSelect(url: string, title: string): void;
}) {
  return <details className="room-example-sources">
    <summary>Example sources</summary>
    <ul>
      {roomExampleSources.map(source => <li key={source.url}>
        <button className="button-secondary" type="button" disabled={disabled}
          onClick={() => onSelect(source.url, source.title)}>
          {source.title} · {source.format}
        </button>
      </li>)}
    </ul>
    <p className="field-hint">Examples use external hosts. Availability and playback permissions may vary.</p>
  </details>;
}
