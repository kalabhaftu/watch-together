'use client';

import { useState } from 'react';
import type { EscalationDecision, ReportEscalation } from '../../../../../../packages/contracts/room-report-escalations';

export function ReportEscalationItem({ item, disabled, onDecide }: {
  item: ReportEscalation;
  disabled: boolean;
  onDecide(reportId: string, status: EscalationDecision): Promise<boolean>;
}) {
  const [decision, setDecision] = useState<EscalationDecision | null>(null);
  return (
    <li className="room-members">
      <h3>{item.reason === 'inappropriate' ? 'Inappropriate content' : item.reason[0]!.toUpperCase() + item.reason.slice(1)}</h3>
      <p>Report <code>{item.reportId}</code></p>
      <p>Room <code>{item.roomId}</code></p>
      <p><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time></p>
      <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{item.note}</p>
      {decision ? (
        <div role="group" aria-label="Confirm escalation decision">
          <p>{decision === 'resolved' ? 'Resolve' : 'Dismiss'} this escalation?</p>
          <button className="button-primary" type="button" disabled={disabled}
            onClick={() => void onDecide(item.reportId, decision).then((done) => { if (done) setDecision(null); })}>{decision === 'resolved' ? 'Resolve escalation' : 'Dismiss escalation'}</button>
          <button className="button-secondary" type="button" disabled={disabled} onClick={() => setDecision(null)}>Cancel</button>
        </div>
      ) : (
        <div>
          <button className="button-secondary" type="button" disabled={disabled} onClick={() => setDecision('resolved')}>Resolve</button>
          <button className="button-secondary" type="button" disabled={disabled} onClick={() => setDecision('dismissed')}>Dismiss</button>
        </div>
      )}
    </li>
  );
}
