'use client';

import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';

type Section = {
  id?: string;
  label: string;
  icon: ComponentProps<typeof HugeiconsIcon>['icon'];
  content: ReactNode;
  badge?: number;
};

function sectionId(section: Section) {
  return section.id ?? section.label;
}

export function SectionSwitcher({
  label,
  sections,
  initialSection,
  selected: controlledSelected,
  onSelect,
}: {
  label: string;
  sections: Section[];
  initialSection?: string;
  selected?: string;
  onSelect?(sectionId: string): void;
}) {
  const id = useId();
  const [internalSelected, setInternalSelected] = useState(initialSection ?? sectionId(sections[0]));
  const selected = controlledSelected ?? internalSelected;
  const active = sections.some((section) => sectionId(section) === selected) ? selected : sectionId(sections[0]);
  function select(next: string) {
    if (controlledSelected === undefined) setInternalSelected(next);
    onSelect?.(next);
  }

  return (
    <div className="section-switcher">
      <div className="section-options" role="group" aria-label={label}>
        {sections.map((section, index) => (
          <button
            key={sectionId(section)}
            type="button"
            aria-pressed={active === sectionId(section)}
            aria-controls={id + index}
            onClick={() => select(sectionId(section))}
          >
            <HugeiconsIcon icon={section.icon} size={18} aria-hidden />
            {section.label}
            {!!section.badge && <span className="section-badge" aria-label={section.badge + ' unread messages'}>{section.badge > 99 ? '99+' : section.badge}</span>}
          </button>
        ))}
      </div>
      {sections.map((section, index) => (
        <div
          key={sectionId(section)}
          id={id + index}
          hidden={sectionId(section) !== active}
          className="section-content"
        >
          {section.content}
        </div>
      ))}
    </div>
  );
}
