export function RoomMessageReadCount({ count }: { count: number | undefined }) {
  if (count === undefined) return null;
  const label = count === 0 ? 'No other members have read through this message' :
    `${count} ${count === 1 ? 'member has' : 'members have'} read through this message`;
  return <span aria-label={label} title={label}>{count === 0 ? 'Sent' : `Read by ${count}`}</span>;
}
