export default function OrderTimeline({ status, stages, timestamps = {} }) {
  const currentIndex = stages.findIndex(([key]) => key === status);
  const visibleStages = stages.slice(0, currentIndex + 1);
  return (
    <ol className='order-timeline list-unstyled'>
      {visibleStages.map(([key, label]) => (
        <li
          key={key}
          className='timeline-item'
          aria-current={key === status ? "step" : undefined}
        >
          <div className='timeline-circle'></div>

          <div>
            <p className='albert-sans-300 mb-0'>{label}</p>
            {timestamps[key] && (
              <small className='albert-sans-400'>
                {new Date(timestamps[key]).toLocaleTimeString("en-NZ", {
                  hour: "numeric",
                  minute: "2-digit",
                  hour12: true,
                  timeZone: "Pacific/Auckland",
                })}
              </small>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
