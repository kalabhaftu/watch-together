import type { Metadata } from 'next';
import { AuthFrame } from '../../../auth-frame';
import { RoomMessageReportReviews } from './room-message-report-reviews';

export const metadata: Metadata = { title: 'Room message reports — Watch' };

export default async function RoomMessageReportsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AuthFrame presence roomId={id} title="Room message reports"><RoomMessageReportReviews key={id} roomId={id} /></AuthFrame>;
}
