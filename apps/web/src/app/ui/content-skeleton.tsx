import styles from './content-skeleton.module.css';

export function ContentSkeleton({ layout, label }: { layout: 'room' | 'list'; label: string }) {
  return (
    <div role="status" className={styles.root}>
      <span className="visually-hidden">{label}</span>
      {layout === 'room' ? (
        <div className={styles.room} aria-hidden="true">
          <div className={styles.stage} />
          <div className={styles.sidebar}>
            <div className={styles.line} />
            <div className={styles.line} />
          </div>
        </div>
      ) : (
        <div className={styles.list} aria-hidden="true">
          {[0, 1, 2].map((row) => <div className={styles.row} key={row} />)}
        </div>
      )}
    </div>
  );
}
