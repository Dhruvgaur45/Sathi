export function MadhubaniBorder({className = ''}: {className?: string}) {
  return (
    <div
      aria-hidden="true"
      className={`w-full overflow-hidden select-none ${className}`}
    >
      <svg
        viewBox="0 0 600 18"
        preserveAspectRatio="none"
        className="w-full h-3.5 block"
      >
        <rect width="600" height="18" fill="#F3EAD8" />
        <line x1="0" y1="2" x2="600" y2="2" stroke="#23170F" strokeWidth="1.5" />
        <line x1="0" y1="16" x2="600" y2="16" stroke="#23170F" strokeWidth="1.5" />
        {Array.from({length: 30}).map((_, i) => {
          const x = i * 20;
          return (
            <g key={i}>
              <polygon
                points={`${x + 2},15 ${x + 10},3 ${x + 18},15`}
                fill={i % 3 === 0 ? '#C4512C' : i % 3 === 1 ? '#F2B705' : '#2B7A4B'}
                stroke="#23170F"
                strokeWidth="1"
              />
              <circle cx={x + 10} cy="11" r="1.7" fill="#FBF7EE" />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
